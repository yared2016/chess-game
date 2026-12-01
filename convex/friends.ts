// convex/friends.ts — Social friends system (Phase 3)
//
// Supports: friend requests, accept/reject/cancel/remove, block/unblock,
// friends list, and online status. Every mutation verifies ownership.
import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { optionalPlayer, requirePlayer } from "./lib/auth";
import { createNotification } from "./notifications";
import { postLedgerEntry } from "./ledger";
import { buildOffsetPage, clampPageSize } from "./lib/pagination";

// ---------------------------------------------------------------- send request
export const sendRequest = mutation({
  args: { toPlayerId: v.id("players") },
  returns: v.id("friendships"),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    if (player._id === args.toPlayerId) throw new Error("cannot-friend-self");

    const target = await ctx.db.get(args.toPlayerId);
    if (!target) throw new Error("player-not-found");

    // Check if blocked
    const blocked = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", args.toPlayerId).eq("blockedId", player._id)
      )
      .first();
    if (blocked) throw new Error("player-blocked-you");

    const iBlockedThem = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", args.toPlayerId)
      )
      .first();
    if (iBlockedThem) throw new Error("you-blocked-this-player");

    // Check existing friendship or pending request
    const existing = await findFriendship(ctx, player._id, args.toPlayerId);
    if (existing) {
      if (existing.status === "accepted") throw new Error("already-friends");
      if (existing.status === "pending") throw new Error("request-already-sent");
      if (existing.status === "rejected") {
        // Allow re-sending if previously rejected
        await ctx.db.patch(existing._id, {
          requesterId: player._id,
          recipientId: args.toPlayerId,
          status: "pending",
          updatedAt: Date.now(),
        });
        await createNotification(ctx, {
          userId: args.toPlayerId,
          type: "friend_request",
          title: "Friend Request",
          message: `${player.username} sent you a friend request`,
          link: `/profile/${encodeURIComponent(player.username)}`,
          friendshipId: existing._id,
          actionKind: "friend_request",
        });
        return existing._id;
      }
    }

    const friendshipId = await ctx.db.insert("friendships", {
      requesterId: player._id,
      recipientId: args.toPlayerId,
      status: "pending",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await createNotification(ctx, {
      userId: args.toPlayerId,
      type: "friend_request",
      title: "Friend Request",
      message: `${player.username} sent you a friend request`,
      link: `/profile/${encodeURIComponent(player.username)}`,
      friendshipId,
      actionKind: "friend_request",
    });

    return friendshipId;
  },
});

// ---------------------------------------------------------------- respond
export const respond = mutation({
  args: {
    friendshipId: v.id("friendships"),
    accept: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const friendship = await ctx.db.get(args.friendshipId);
    if (!friendship) throw new Error("friendship-not-found");
    if (friendship.recipientId !== player._id) throw new Error("not-your-request");
    if (friendship.status !== "pending") throw new Error("request-not-pending");

    const now = Date.now();

    if (args.accept) {
      await ctx.db.patch(args.friendshipId, {
        status: "accepted",
        updatedAt: now,
      });

      await createNotification(ctx, {
        userId: friendship.requesterId,
        type: "friend_accepted",
        title: "Friend Request Accepted",
        message: `${player.username} accepted your friend request`,
        link: `/profile/${encodeURIComponent(player.username)}`,
        friendshipId: args.friendshipId,
        actionKind: "system",
      });
    } else {
      await ctx.db.patch(args.friendshipId, {
        status: "rejected",
        updatedAt: now,
      });
    }
    return null;
  },
});

// ---------------------------------------------------------------- cancel request
export const cancelRequest = mutation({
  args: { friendshipId: v.id("friendships") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const friendship = await ctx.db.get(args.friendshipId);
    if (!friendship) throw new Error("friendship-not-found");
    if (friendship.requesterId !== player._id) throw new Error("not-your-request");
    if (friendship.status !== "pending") throw new Error("request-not-pending");

    await ctx.db.delete(args.friendshipId);
    return null;
  },
});

// ---------------------------------------------------------------- remove friend
export const removeFriend = mutation({
  args: {
    friendshipId: v.optional(v.id("friendships")),
    playerId: v.optional(v.id("players")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    let friendship = args.friendshipId ? await ctx.db.get(args.friendshipId) : null;
    if (!friendship && args.playerId) {
      friendship = await findFriendship(ctx, player._id, args.playerId);
    }
    if (!friendship) return null; // already removed/no-op

    if (friendship.requesterId !== player._id && friendship.recipientId !== player._id) {
      throw new Error("not-your-friendship");
    }

    await ctx.db.delete(friendship._id);
    return null;
  },
});

// ---------------------------------------------------------------- block
export const blockPlayer = mutation({
  args: { blockedId: v.id("players") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    if (player._id === args.blockedId) throw new Error("cannot-block-self");

    // Remove any existing friendship in either direction
    const asRequester = await ctx.db
      .query("friendships")
      .withIndex("by_requesterId_and_recipientId", (q) =>
        q.eq("requesterId", player._id).eq("recipientId", args.blockedId)
      )
      .collect();
    for (const f of asRequester) {
      await ctx.db.delete(f._id);
    }

    const asRecipient = await ctx.db
      .query("friendships")
      .withIndex("by_requesterId_and_recipientId", (q) =>
        q.eq("requesterId", args.blockedId).eq("recipientId", player._id)
      )
      .collect();
    for (const f of asRecipient) {
      await ctx.db.delete(f._id);
    }

    // Cancel and refund any pending challenges between these players
    const now = Date.now();
    const pendingFromCaller = await ctx.db
      .query("challenges")
      .withIndex("by_fromId_and_status", (q) =>
        q.eq("fromId", player._id).eq("status", "pending")
      )
      .collect();
    const myToThem = pendingFromCaller.filter((c) => c.toId === args.blockedId);

    const pendingFromTarget = await ctx.db
      .query("challenges")
      .withIndex("by_fromId_and_status", (q) =>
        q.eq("fromId", args.blockedId).eq("status", "pending")
      )
      .collect();
    const themToMe = pendingFromTarget.filter((c) => c.toId === player._id);

    for (const c of [...myToThem, ...themToMe]) {
      const stake = c.stake ?? 0;
      if (stake > 0) {
        const wallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", c.fromId))
          .unique();
        if (wallet) {
          const stakeSantims = stake * 100;
          const avail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
          const locked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);
          const refundSantims = Math.min(locked, stakeSantims);
          const newAvail = avail + refundSantims;
          const newLocked = Math.max(0, locked - refundSantims);

          await postLedgerEntry(ctx, {
            userId: c.fromId,
            walletId: wallet._id,
            entryType: "match_unlock",
            amountSantims: refundSantims,
            balanceAfterSantims: newAvail,
            lockedAfterSantims: newLocked,
            referenceType: "match",
            referenceId: `challenge_${c._id}`,
            idempotencyKey: `challenge_block_refund_${c._id}`,
            description: `Challenge cancelled due to player block (${stake} ETB)`,
            now,
          });

          await ctx.db.patch(wallet._id, {
            availableSantims: newAvail,
            availableBalance: newAvail / 100,
            lockedSantims: newLocked,
            lockedBalance: newLocked / 100,
            updatedAt: now,
          });
        }
      }

      await ctx.db.patch(c._id, {
        status: "cancelled",
        respondedAt: now,
      });
    }

    // Check if already blocked
    const existing = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", args.blockedId)
      )
      .first();
    if (existing) return null; // Already blocked

    await ctx.db.insert("blocks", {
      blockerId: player._id,
      blockedId: args.blockedId,
      createdAt: now,
    });
    return null;
  },
});

// ---------------------------------------------------------------- unblock
export const unblockPlayer = mutation({
  args: { blockedId: v.id("players") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const block = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", args.blockedId)
      )
      .first();
    if (block) await ctx.db.delete(block._id);
    return null;
  },
});

// ---------------------------------------------------------------- queries
export const myFriends = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];

    // Get all accepted friendships where user is either requester or recipient
    const asRequester = await ctx.db
      .query("friendships")
      .withIndex("by_requesterId_and_status", (q) =>
        q.eq("requesterId", player._id).eq("status", "accepted")
      )
      .collect();

    const asRecipient = await ctx.db
      .query("friendships")
      .withIndex("by_recipientId_and_status", (q) =>
        q.eq("recipientId", player._id).eq("status", "accepted")
      )
      .collect();

    const myBlocks = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId", (q) => q.eq("blockerId", player._id))
      .collect();
    const blockedSet = new Set(myBlocks.map((b) => b.blockedId));

    const friendships = [...asRequester, ...asRecipient];
    const friends = [];

    for (const f of friendships) {
      const friendId = f.requesterId === player._id ? f.recipientId : f.requesterId;
      if (blockedSet.has(friendId)) continue;
      const friend = await ctx.db.get(friendId);
      if (!friend) continue;
      friends.push({
        friendshipId: f._id,
        _id: friend._id,
        username: friend.username,
        avatarUrl: friend.avatarUrl,
        rating: friend.rating,
        ratingHuman: friend.ratingHuman,
        since: f.updatedAt,
      });
    }

    return friends.sort((a, b) => b.since - a.since);
  },
});

export const myFriendsPaginated = query({
  args: {
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pageSize = clampPageSize(args.pageSize);
    const player = await optionalPlayer(ctx);
    if (!player) return buildOffsetPage([], 1, pageSize);

    const [asRequester, asRecipient, myBlocks] = await Promise.all([
      ctx.db
        .query("friendships")
        .withIndex("by_requesterId_and_status", (q) =>
          q.eq("requesterId", player._id).eq("status", "accepted"),
        )
        .collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_recipientId_and_status", (q) =>
          q.eq("recipientId", player._id).eq("status", "accepted"),
        )
        .collect(),
      ctx.db
        .query("blocks")
        .withIndex("by_blockerId", (q) => q.eq("blockerId", player._id))
        .collect(),
    ]);

    const blockedSet = new Set(myBlocks.map((b) => b.blockedId));
    const filteredFriendships = [...asRequester, ...asRecipient]
      .filter((f) => {
        const friendId = f.requesterId === player._id ? f.recipientId : f.requesterId;
        return !blockedSet.has(friendId);
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const friendDocs = await Promise.all(
      filteredFriendships.map((f) =>
        ctx.db.get(f.requesterId === player._id ? f.recipientId : f.requesterId),
      ),
    );

    const searchLower = args.search?.trim().toLowerCase() ?? "";
    const friends = [];
    for (let i = 0; i < filteredFriendships.length; i++) {
      const f = filteredFriendships[i];
      const friend = friendDocs[i];
      if (!friend) continue;
      if (searchLower && !friend.username.toLowerCase().includes(searchLower)) continue;
      friends.push({
        friendshipId: f._id,
        _id: friend._id,
        username: friend.username,
        avatarUrl: friend.avatarUrl,
        rating: friend.rating,
        ratingHuman: friend.ratingHuman,
        since: f.updatedAt,
      });
    }

    return buildOffsetPage(friends, args.page, pageSize);
  },
});

export const myIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const pending = await ctx.db
      .query("friendships")
      .withIndex("by_recipientId_and_status", (q) =>
        q.eq("recipientId", player._id).eq("status", "pending")
      )
      .collect();

    const requests = [];
    for (const f of pending) {
      const requester = await ctx.db.get(f.requesterId);
      if (!requester) continue;
      requests.push({
        friendshipId: f._id,
        _id: requester._id,
        username: requester.username,
        avatarUrl: requester.avatarUrl,
        rating: requester.rating,
        createdAt: f.createdAt,
      });
    }
    return requests;
  },
});

export const myOutgoingRequests = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const pending = await ctx.db
      .query("friendships")
      .withIndex("by_requesterId_and_status", (q) =>
        q.eq("requesterId", player._id).eq("status", "pending")
      )
      .collect();

    const requests = [];
    for (const f of pending) {
      const recipient = await ctx.db.get(f.recipientId);
      if (!recipient) continue;
      requests.push({
        friendshipId: f._id,
        _id: recipient._id,
        username: recipient.username,
        avatarUrl: recipient.avatarUrl,
        rating: recipient.rating,
        createdAt: f.createdAt,
      });
    }
    return requests;
  },
});

export const myBlocks = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const blocks = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId", (q) => q.eq("blockerId", player._id))
      .collect();

    const blockedPlayers = [];
    for (const b of blocks) {
      const blocked = await ctx.db.get(b.blockedId);
      if (!blocked) continue;
      blockedPlayers.push({
        blockId: b._id,
        _id: blocked._id,
        username: blocked.username,
        avatarUrl: blocked.avatarUrl,
        blockedAt: b.createdAt,
      });
    }
    return blockedPlayers;
  },
});

export const isFriend = query({
  args: { playerId: v.id("players") },
  handler: async (ctx, args) => {
    const player = await optionalPlayer(ctx);
    if (!player) return { status: "none" as const };
    if (player._id === args.playerId) return { status: "self" as const };

    // Check if blocked first
    const blocked = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", args.playerId)
      )
      .first();
    if (blocked) return { status: "blocked" as const };

    const blockedBy = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", args.playerId).eq("blockedId", player._id)
      )
      .first();
    if (blockedBy) return { status: "blocked_by" as const };

    const friendship = await findFriendship(ctx, player._id, args.playerId);
    if (!friendship) {
      return { status: "none" as const };
    }

    if (friendship.status === "accepted") return { status: "friends" as const, friendshipId: friendship._id };
    if (friendship.status === "pending") {
      if (friendship.requesterId === player._id) {
        return { status: "request_sent" as const, friendshipId: friendship._id };
      }
      return { status: "request_received" as const, friendshipId: friendship._id };
    }
    return { status: "none" as const };
  },
});

// ---------------------------------------------------------------- helpers
async function findFriendship(
  ctx: QueryCtx | MutationCtx,
  playerA: Id<"players">,
  playerB: Id<"players">,
) {
  // Check both directions since either could be requester
  const aToB = await ctx.db
    .query("friendships")
    .withIndex("by_requesterId_and_recipientId", (q) =>
      q.eq("requesterId", playerA).eq("recipientId", playerB)
    )
    .first();
  if (aToB) return aToB;

  const bToA = await ctx.db
    .query("friendships")
    .withIndex("by_requesterId_and_recipientId", (q) =>
      q.eq("requesterId", playerB).eq("recipientId", playerA)
    )
    .first();
  return bToA ?? null;
}
