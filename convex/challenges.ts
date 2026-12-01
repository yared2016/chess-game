// convex/challenges.ts — Direct player search & challenge matchmaking
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requirePlayer, optionalPlayer } from "./lib/auth";
import {
  CHALLENGE_TIMEOUT_MS,
  expireChallengeIfStale,
  getChallengeExpiresAt,
  refundChallengeStake,
  respondToChallengeCore,
} from "./lib/challengeLifecycle";
import { getPreset } from "./lib/timeControl";
import { createNotification } from "./notifications";
import { postLedgerEntry } from "./ledger";

export { CHALLENGE_TIMEOUT_MS };

export const expireStale = internalMutation({
  args: {},
  returns: v.object({ expiredCount: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - CHALLENGE_TIMEOUT_MS;
    const stale = await ctx.db
      .query("challenges")
      .withIndex("by_status_and_createdAt", (q) =>
        q.eq("status", "pending").lt("createdAt", cutoff),
      )
      .take(50);

    for (const challenge of stale) {
      await expireChallengeIfStale(ctx, challenge, now);
    }

    return { expiredCount: stale.length };
  },
});

export const searchPlayers = query({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const search = args.query.trim().toLowerCase();
    if (search.length < 2) return [];

    // Filter out blocked users in both directions
    const myBlocks = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId", (q) => q.eq("blockerId", player._id))
      .collect();
    const blockedByOthers = await ctx.db
      .query("blocks")
      .withIndex("by_blockedId", (q) => q.eq("blockedId", player._id))
      .collect();

    const blockedSet = new Set([
      ...myBlocks.map((b) => b.blockedId),
      ...blockedByOthers.map((b) => b.blockerId),
    ]);

    const all = await ctx.db.query("players").take(100);
    const matched = all
      .filter((p) => {
        if (p._id === player._id) return false;
        if (blockedSet.has(p._id)) return false;
        const matchesUsername =
          p.usernameLower.includes(search) || p.username.toLowerCase().includes(search);
        const matchesDisplay = p.displayName
          ? p.displayName.toLowerCase().includes(search)
          : false;
        return matchesUsername || matchesDisplay;
      })
      .slice(0, 25);

    return matched.map((p) => ({
      _id: p._id,
      username: p.username,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
      ratingHuman: p.ratingHuman,
    }));
  },
});

export const createChallenge = mutation({
  args: {
    toPlayerId: v.id("players"),
    stake: v.optional(v.number()),
    timeControlKey: v.optional(v.string()),
    preferredColor: v.optional(v.union(v.literal("white"), v.literal("black"), v.literal("random"))),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    if (player.isFairPlayBanned) throw new Error("account-banned-fair-play");
    if (player._id === args.toPlayerId) {
      throw new Error("cannot-challenge-self");
    }

    const toPlayer = await ctx.db.get(args.toPlayerId);
    if (!toPlayer) throw new Error("player-not-found");
    if (toPlayer.isFairPlayBanned) throw new Error("player-banned-fair-play");

    // Check if either player has blocked the other
    const theyBlockedMe = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", args.toPlayerId).eq("blockedId", player._id)
      )
      .first();
    if (theyBlockedMe) throw new Error("player-blocked-you");

    const iBlockedThem = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", args.toPlayerId)
      )
      .first();
    if (iBlockedThem) throw new Error("you-blocked-this-player");

    const stake = args.stake ?? 0;
    if (stake > 0) {
      if (stake < 10 || !Number.isInteger(stake)) {
        throw new Error("invalid-stake");
      }

      const wallet = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", player._id))
        .unique();

      if (!wallet) throw new Error("wallet-not-found");
      if (wallet.status === "frozen") throw new Error("wallet-is-frozen");
      if (wallet.stakingRestricted) throw new Error("wallet-restricted");

      const stakeSantims = stake * 100;
      const currentAvail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
      const currentLocked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);

      if (currentAvail < stakeSantims) {
        throw new Error("insufficient-funds");
      }

      const newAvail = currentAvail - stakeSantims;
      const newLocked = currentLocked + stakeSantims;

      await postLedgerEntry(ctx, {
        userId: player._id,
        walletId: wallet._id,
        entryType: "match_lock",
        amountSantims: stakeSantims,
        balanceAfterSantims: newAvail,
        lockedAfterSantims: newLocked,
        referenceType: "match",
        referenceId: `challenge_out_${player._id}`,
        idempotencyKey: `challenge_lock_${player._id}_${Date.now()}`,
        description: `Direct challenge stake lock (${stake} ETB)`,
      });

      await ctx.db.patch(wallet._id, {
        availableSantims: newAvail,
        availableBalance: newAvail / 100,
        lockedSantims: newLocked,
        lockedBalance: newLocked / 100,
        updatedAt: Date.now(),
      });
    }

    const now = Date.now();
    const expiresAt = now + CHALLENGE_TIMEOUT_MS;
    const challengeId = await ctx.db.insert("challenges", {
      fromId: player._id,
      toId: args.toPlayerId,
      stake: stake > 0 ? stake : undefined,
      timeControlKey: args.timeControlKey,
      preferredColor: args.preferredColor,
      status: "pending",
      createdAt: now,
      expiresAt,
    });

    const tc = args.timeControlKey ? getPreset(args.timeControlKey) : null;
    const tcDesc = tc ? ` · ${tc.label} ${tc.category}` : "";

    await createNotification(ctx, {
      userId: args.toPlayerId,
      type: "challenge_received",
      title: "New Match Challenge! ⚔️",
      message: `${player.username} challenged you to a ${stake > 0 ? `${stake} ETB match` : "casual game"}${tcDesc}!`,
      link: `/play?challengeId=${challengeId}`,
      actionKind: "challenge",
      challengeId,
      expiresAt,
    });

    return { challengeId };
  },
});

export const myIncomingChallenges = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const now = Date.now();
    const challenges = await ctx.db
      .query("challenges")
      .withIndex("by_toId_and_status", (q) => q.eq("toId", player._id).eq("status", "pending"))
      .order("desc")
      .take(10);

    const myBlocks = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId", (q) => q.eq("blockerId", player._id))
      .collect();
    const blockedSet = new Set(myBlocks.map((b) => b.blockedId));

    const activeChallenges = challenges.filter(
      (c) => now - c.createdAt <= CHALLENGE_TIMEOUT_MS && !blockedSet.has(c.fromId)
    );

    return await Promise.all(
      activeChallenges.map(async (c) => {
        const fromPlayer = await ctx.db.get(c.fromId);
        return {
          ...c,
          remainingMs: Math.max(0, CHALLENGE_TIMEOUT_MS - (now - c.createdAt)),
          fromPlayer: fromPlayer
            ? {
                _id: fromPlayer._id,
                username: fromPlayer.username,
                avatarUrl: fromPlayer.avatarUrl,
                ratingHuman: fromPlayer.ratingHuman,
              }
            : null,
        };
      })
    );
  },
});

export const myOutgoingChallenges = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const now = Date.now();
    const challenges = await ctx.db
      .query("challenges")
      .withIndex("by_fromId_and_status", (q) => q.eq("fromId", player._id))
      .order("desc")
      .take(10);

    return await Promise.all(
      challenges.map(async (c) => {
        const toPlayer = await ctx.db.get(c.toId);
        let gameStatus: string | null = null;
        if (c.gameId) {
          const game = await ctx.db.get(c.gameId);
          gameStatus = game?.status ?? null;
        }
        const isExpired = c.status === "pending" && now - c.createdAt > CHALLENGE_TIMEOUT_MS;
        return {
          ...c,
          isExpired,
          remainingMs: Math.max(0, CHALLENGE_TIMEOUT_MS - (now - c.createdAt)),
          gameStatus,
          toPlayer: toPlayer
            ? {
                _id: toPlayer._id,
                username: toPlayer.username,
                avatarUrl: toPlayer.avatarUrl,
                ratingHuman: toPlayer.ratingHuman,
              }
            : null,
        };
      })
    );
  },
});

export const respond = mutation({
  args: {
    challengeId: v.id("challenges"),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const challenge = await ctx.db.get(args.challengeId);
    if (!challenge) throw new Error("challenge-not-found");
    return await respondToChallengeCore(ctx, player, challenge, args.accept, Date.now());
  },
});

export const cancel = mutation({
  args: { challengeId: v.id("challenges") },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const challenge = await ctx.db.get(args.challengeId);
    if (!challenge) throw new Error("challenge-not-found");
    if (challenge.fromId !== player._id) throw new Error("unauthorized-challenge");
    if (challenge.status !== "pending") return;

    const now = Date.now();
    const isExpired = now - challenge.createdAt > CHALLENGE_TIMEOUT_MS;
    const stake = challenge.stake ?? 0;
    await refundChallengeStake(
      ctx,
      challenge,
      `challenge_cancel_refund_${challenge._id}`,
      `Challenge cancelled stake refund (${stake} ETB)`,
      now,
    );

    await ctx.db.patch(challenge._id, {
      status: isExpired ? "expired" : "cancelled",
      respondedAt: now,
    });
  },
});

export const requestRematch = mutation({
  args: {
    parentGameId: v.id("games"),
    stake: v.optional(v.number()),
    timeControlKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const parentGame = await ctx.db.get(args.parentGameId);
    if (!parentGame) throw new Error("game-not-found");
    if (parentGame.status === "active" || parentGame.status === "waiting") {
      throw new Error("game-still-active");
    }

    if (parentGame.mode !== "online") {
      throw new Error("rematch-only-for-online-games");
    }

    // Must be a seated participant
    if (parentGame.whiteId !== player._id && parentGame.blackId !== player._id) {
      throw new Error("not-a-participant");
    }

    const toPlayerId = parentGame.whiteId === player._id ? parentGame.blackId! : parentGame.whiteId!;

    // Check if either player has blocked the other
    const theyBlockedMe = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", toPlayerId).eq("blockedId", player._id)
      )
      .first();
    if (theyBlockedMe) throw new Error("player-blocked-you");

    const iBlockedThem = await ctx.db
      .query("blocks")
      .withIndex("by_blockerId_and_blockedId", (q) =>
        q.eq("blockerId", player._id).eq("blockedId", toPlayerId)
      )
      .first();
    if (iBlockedThem) throw new Error("you-blocked-this-player");

    const now = Date.now();
    // Clean up any stale expired rematches and check if a live pending/active rematch exists
    const existingRematches = await ctx.db
      .query("challenges")
      .withIndex("by_parentGameId", (q) => q.eq("parentGameId", args.parentGameId))
      .collect();

    for (const c of existingRematches) {
      if (c.status === "pending") {
        const expired = await expireChallengeIfStale(ctx, c, now);
        if (expired) continue;
        if (c.fromId === toPlayerId) {
          throw new Error("opponent-already-offered-rematch");
        }
        return { challengeId: c._id, status: "pending" };
      }
      if (c.status === "accepted" && c.gameId) {
        const acceptedGame = await ctx.db.get("games", c.gameId);
        if (acceptedGame && (acceptedGame.status === "active" || acceptedGame.status === "waiting")) {
          return { challengeId: c._id, gameId: c.gameId, status: "accepted" };
        }
      }
    }

    const stake = args.stake ?? 0;
    if (stake > 0) {
      if (stake < 10 || !Number.isInteger(stake)) {
        throw new Error("invalid-stake");
      }

      const wallet = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", player._id))
        .unique();

      if (!wallet) throw new Error("wallet-not-found");
      if (wallet.status === "frozen") throw new Error("wallet-is-frozen");
      if (wallet.stakingRestricted) throw new Error("wallet-restricted");

      const stakeSantims = stake * 100;
      const currentAvail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
      const currentLocked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);

      if (currentAvail < stakeSantims) {
        throw new Error("insufficient-funds");
      }

      const newAvail = currentAvail - stakeSantims;
      const newLocked = currentLocked + stakeSantims;

      await postLedgerEntry(ctx, {
        userId: player._id,
        walletId: wallet._id,
        entryType: "match_lock",
        amountSantims: stakeSantims,
        balanceAfterSantims: newAvail,
        lockedAfterSantims: newLocked,
        referenceType: "match",
        referenceId: `rematch_out_${player._id}_${args.parentGameId}_${now}`,
        idempotencyKey: `rematch_lock_${player._id}_${args.parentGameId}_${now}`,
        description: `Rematch stake lock (${stake} ETB)`,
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

    const expiresAt = now + CHALLENGE_TIMEOUT_MS;
    const challengeId = await ctx.db.insert("challenges", {
      fromId: player._id,
      toId: toPlayerId,
      parentGameId: args.parentGameId,
      previousWhiteId: parentGame.whiteId ?? undefined,
      previousBlackId: parentGame.blackId ?? undefined,
      stake: stake > 0 ? stake : undefined,
      timeControlKey: args.timeControlKey,
      status: "pending",
      createdAt: now,
      expiresAt,
    });

    const tc = args.timeControlKey ? getPreset(args.timeControlKey) : null;
    const tcDesc = tc ? ` · ${tc.label} ${tc.category}` : "";

    await createNotification(ctx, {
      userId: toPlayerId,
      type: "rematch_received",
      title: "Rematch Challenge! ⚔️",
      message: `${player.username} offered a rematch${stake > 0 ? ` (${stake} ETB)` : ""}${tcDesc}!`,
      link: `/game/${args.parentGameId}?rematch=${challengeId}`,
      actionKind: "rematch",
      challengeId,
      parentGameId: args.parentGameId,
      expiresAt,
    });

    return { challengeId, status: "pending" };
  },
});

export const getRematchForGame = query({
  args: { gameId: v.id("games") },
  handler: async (ctx, args) => {
    const player = await optionalPlayer(ctx);
    if (!player) return null;

    const challenges = await ctx.db
      .query("challenges")
      .withIndex("by_parentGameId", (q) => q.eq("parentGameId", args.gameId))
      .order("desc")
      .take(10);

    const active = challenges.find(
      (c) =>
        c.status === "pending" ||
        c.status === "accepted" ||
        c.status === "declined" ||
        c.status === "cancelled" ||
        c.status === "expired",
    );
    if (!active) return null;

    const [fromPlayer, toPlayer, rematchGame] = await Promise.all([
      ctx.db.get(active.fromId),
      ctx.db.get(active.toId),
      active.gameId ? ctx.db.get("games", active.gameId) : Promise.resolve(null),
    ]);

    // Calculate what color the current viewer would play in this rematch
    let viewerColor: "w" | "b" | null = null;
    if (active.previousWhiteId && active.previousBlackId) {
      if (player._id === active.previousWhiteId) {
        viewerColor = "b"; // Was white, now black
      } else if (player._id === active.previousBlackId) {
        viewerColor = "w"; // Was black, now white
      }
    }

    return {
      _id: active._id,
      fromId: active.fromId,
      toId: active.toId,
      fromUsername: fromPlayer?.username ?? "Opponent",
      toUsername: toPlayer?.username ?? "Opponent",
      fromAvatarUrl: fromPlayer?.avatarUrl,
      toAvatarUrl: toPlayer?.avatarUrl,
      stake: active.stake ?? 0,
      timeControlKey: active.timeControlKey,
      status: active.status,
      gameId: active.gameId,
      gameStatus: rematchGame?.status ?? null,
      isSender: active.fromId === player._id,
      viewerColor,
      createdAt: active.createdAt,
      expiresAt: getChallengeExpiresAt(active),
      respondedAt: active.respondedAt,
    };
  },
});
