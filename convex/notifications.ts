// convex/notifications.ts — Validated In-App & Push Notification System
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { optionalPlayer, requirePlayer } from "./lib/auth";
import {
  CHALLENGE_TIMEOUT_MS,
  expireChallengeIfStale,
  getChallengeExpiresAt,
  respondToChallengeCore,
} from "./lib/challengeLifecycle";
import { isFeatureEnabled } from "./lib/featureFlags";
import {
  createNotification as createNotificationHelper,
  escapeEmailHtml,
  type CreateNotificationInput,
  type NotificationActionKind,
  type NotificationType,
} from "./lib/notify";
import { buildCursorPage, buildOffsetPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";

export type { NotificationType, NotificationActionKind, CreateNotificationInput };
export const createNotification = createNotificationHelper;

const NOTIFICATION_BATCH_LIMIT = 200;

export type NotificationResolvedStatus =
  | "pending"
  | "expired"
  | "accepted"
  | "declined"
  | "cancelled"
  | "game_active"
  | "game_finished"
  | "unavailable"
  | "completed"
  | "info";

export interface NotificationResolution {
  kind: NotificationActionKind;
  status: NotificationResolvedStatus;
  statusLabel: string;
  actionable: boolean;
  href: string | null;
  ctaLabel: string | null;
  expiresAt: number | null;
  challengeId: Id<"challenges"> | null;
  gameId: Id<"games"> | null;
  parentGameId: Id<"games"> | null;
  friendshipId: Id<"friendships"> | null;
  stake: number | null;
  timeControlKey: string | null;
  isIncomingChallenge: boolean;
  isIncomingFriendRequest: boolean;
}

function parseLinkParts(link: string | undefined): {
  path: string;
  queryChallengeId: string | null;
  queryRematchId: string | null;
  gamePathId: string | null;
  profileUsername: string | null;
} {
  if (!link) {
    return {
      path: "",
      queryChallengeId: null,
      queryRematchId: null,
      gamePathId: null,
      profileUsername: null,
    };
  }
  const [rawPath, rawQuery = ""] = link.split("?");
  const path = rawPath ?? "";
  let queryChallengeId: string | null = null;
  let queryRematchId: string | null = null;
  for (const part of rawQuery.split("&")) {
    if (!part) continue;
    const eqIdx = part.indexOf("=");
    if (eqIdx < 0) continue;
    const key = part.slice(0, eqIdx);
    const val = part.slice(eqIdx + 1);
    if (key === "challengeId" && val) queryChallengeId = decodeURIComponent(val);
    if (key === "rematch" && val) queryRematchId = decodeURIComponent(val);
  }
  const gameMatch = /^\/game\/([^/?#]+)/i.exec(path);
  const profileMatch = /^\/profile\/([^/?#]+)/i.exec(path);
  return {
    path,
    queryChallengeId,
    queryRematchId,
    gamePathId: gameMatch?.[1] ?? null,
    profileUsername: profileMatch?.[1] ? decodeURIComponent(profileMatch[1]) : null,
  };
}

function isDisabledRoute(path: string): boolean {
  if (!isFeatureEnabled("tournaments") && (path === "/tournaments" || path.startsWith("/tournaments/"))) {
    return true;
  }
  if (!isFeatureEnabled("puzzles") && (path === "/puzzles" || path.startsWith("/puzzles/"))) {
    return true;
  }
  return false;
}

function isRematchNotification(n: Doc<"notifications">): boolean {
  return (
    n.type.startsWith("rematch_") ||
    n.actionKind === "rematch" ||
    n.parentGameId !== undefined ||
    (n.type === "challenge_received" &&
      (n.title.toLowerCase().includes("rematch") || /^\/game\//i.test(n.link ?? "")))
  );
}

function isGameLive(game: Doc<"games"> | null | undefined): boolean {
  return Boolean(game && (game.status === "active" || game.status === "waiting"));
}

async function resolveChallengeForNotification(
  ctx: QueryCtx | MutationCtx,
  notif: Doc<"notifications">,
  playerId: Id<"players">,
): Promise<Doc<"challenges"> | null> {
  const parts = parseLinkParts(notif.link);
  const explicitChallengeStr =
    notif.challengeId ?? parts.queryRematchId ?? parts.queryChallengeId;
  if (explicitChallengeStr) {
    const cid = ctx.db.normalizeId("challenges", explicitChallengeStr);
    if (cid) {
      const ch = await ctx.db.get("challenges", cid);
      if (ch) return ch;
    }
  }

  const isRematch = isRematchNotification(notif);
  if (isRematch) {
    const parentIdStr = notif.parentGameId ?? parts.gamePathId;
    const parentId = parentIdStr ? ctx.db.normalizeId("games", parentIdStr) : null;
    if (parentId) {
      const candidates = await ctx.db
        .query("challenges")
        .withIndex("by_parentGameId", (q) => q.eq("parentGameId", parentId))
        .order("desc")
        .take(8);
      if (candidates.length > 0) {
        let best = candidates[0]!;
        let bestDist = Math.abs(best.createdAt - notif.createdAt);
        for (const cand of candidates) {
          const dist = Math.abs(cand.createdAt - notif.createdAt);
          if (dist < bestDist) {
            best = cand;
            bestDist = dist;
          }
        }
        return best;
      }
    }
  }

  // Legacy direct challenge notification linked only to `/play`
  if (notif.type === "challenge_received") {
    const pending = await ctx.db
      .query("challenges")
      .withIndex("by_toId_and_status", (q) => q.eq("toId", playerId).eq("status", "pending"))
      .order("desc")
      .take(10);
    const matched = pending.find((c) => Math.abs(c.createdAt - notif.createdAt) <= 10_000);
    if (matched) return matched;
  }

  return null;
}

async function resolveFriendshipForNotification(
  ctx: QueryCtx | MutationCtx,
  notif: Doc<"notifications">,
  playerId: Id<"players">,
): Promise<Doc<"friendships"> | null> {
  if (notif.friendshipId) {
    const f = await ctx.db.get("friendships", notif.friendshipId);
    if (f) return f;
  }
  const parts = parseLinkParts(notif.link);
  if (parts.profileUsername) {
    const other = await ctx.db
      .query("players")
      .withIndex("by_usernameLower", (q) =>
        q.eq("usernameLower", parts.profileUsername!.toLowerCase()),
      )
      .unique();
    if (other) {
      const incoming = await ctx.db
        .query("friendships")
        .withIndex("by_requesterId_and_recipientId", (q) =>
          q.eq("requesterId", other._id).eq("recipientId", playerId),
        )
        .first();
      if (incoming) return incoming;
      const outgoing = await ctx.db
        .query("friendships")
        .withIndex("by_requesterId_and_recipientId", (q) =>
          q.eq("requesterId", playerId).eq("recipientId", other._id),
        )
        .first();
      if (outgoing) return outgoing;
    }
  }
  return null;
}

function buildWalletResolution(notif: Doc<"notifications">): NotificationResolution {
  const href = notif.link && notif.link.startsWith("/") ? notif.link : "/wallet";
  return {
    kind: "wallet",
    status: "completed",
    statusLabel:
      notif.type === "deposit_rejected" ||
      notif.type === "withdrawal_rejected" ||
      notif.type === "chapa_payment_failed"
        ? "Action / Refunded"
        : "Wallet Update",
    actionable: true,
    href,
    ctaLabel: "View in Wallet",
    expiresAt: null,
    challengeId: null,
    gameId: null,
    parentGameId: null,
    friendshipId: null,
    stake: null,
    timeControlKey: null,
    isIncomingChallenge: false,
    isIncomingFriendRequest: false,
  };
}

async function resolveNotificationState(
  ctx: QueryCtx | MutationCtx,
  notif: Doc<"notifications">,
  playerId: Id<"players">,
): Promise<NotificationResolution> {
  const parts = parseLinkParts(notif.link);

  if (isDisabledRoute(parts.path)) {
    return {
      kind: "system",
      status: "unavailable",
      statusLabel: "Temporarily Paused",
      actionable: false,
      href: null,
      ctaLabel: null,
      expiresAt: null,
      challengeId: null,
      gameId: null,
      parentGameId: null,
      friendshipId: null,
      stake: null,
      timeControlKey: null,
      isIncomingChallenge: false,
      isIncomingFriendRequest: false,
    };
  }

  if (
    notif.type.startsWith("deposit_") ||
    notif.type.startsWith("withdrawal_") ||
    notif.type.startsWith("chapa_")
  ) {
    return buildWalletResolution(notif);
  }

  if (notif.type === "friend_request" || notif.type === "friend_accepted") {
    const friendship = await resolveFriendshipForNotification(ctx, notif, playerId);
    const safeProfileHref = notif.link && notif.link.startsWith("/") ? notif.link : "/friends";

    if (notif.type === "friend_request") {
      if (!friendship) {
        return {
          kind: "friend_request",
          status: "unavailable",
          statusLabel: "Request Closed",
          actionable: false,
          href: safeProfileHref,
          ctaLabel: "View Friends",
          expiresAt: null,
          challengeId: null,
          gameId: null,
          parentGameId: null,
          friendshipId: null,
          stake: null,
          timeControlKey: null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }
      if (friendship.status === "pending") {
        const isRecipient = friendship.recipientId === playerId;
        return {
          kind: "friend_request",
          status: "pending",
          statusLabel: "Request Pending",
          actionable: true,
          href: safeProfileHref,
          ctaLabel: isRecipient ? "Review Request" : "View Friends",
          expiresAt: null,
          challengeId: null,
          gameId: null,
          parentGameId: null,
          friendshipId: friendship._id,
          stake: null,
          timeControlKey: null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: isRecipient,
        };
      }
      if (friendship.status === "accepted") {
        return {
          kind: "friend_request",
          status: "accepted",
          statusLabel: "Friends",
          actionable: false,
          href: safeProfileHref,
          ctaLabel: "View Profile",
          expiresAt: null,
          challengeId: null,
          gameId: null,
          parentGameId: null,
          friendshipId: friendship._id,
          stake: null,
          timeControlKey: null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }
      return {
        kind: "friend_request",
        status: "declined",
        statusLabel: "Declined",
        actionable: false,
        href: safeProfileHref,
        ctaLabel: "View Profile",
        expiresAt: null,
        challengeId: null,
        gameId: null,
        parentGameId: null,
        friendshipId: friendship._id,
        stake: null,
        timeControlKey: null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      };
    }

    return {
      kind: "system",
      status: "accepted",
      statusLabel: "Friends",
      actionable: true,
      href: safeProfileHref,
      ctaLabel: "View Profile",
      expiresAt: null,
      challengeId: null,
      gameId: null,
      parentGameId: null,
      friendshipId: friendship?._id ?? null,
      stake: null,
      timeControlKey: null,
      isIncomingChallenge: false,
      isIncomingFriendRequest: false,
    };
  }

  if (
    notif.type.startsWith("challenge_") ||
    notif.type.startsWith("rematch_")
  ) {
    const isRematch = isRematchNotification(notif);
    const kind: NotificationActionKind = isRematch ? "rematch" : "challenge";
    const challenge = await resolveChallengeForNotification(ctx, notif, playerId);

    if (challenge) {
      const expiresAt = getChallengeExpiresAt(challenge);
      const isIncoming = challenge.toId === playerId;
      const parentGameId = challenge.parentGameId ?? notif.parentGameId ?? null;

      if (challenge.status === "pending") {
        return {
          kind,
          status: "pending",
          statusLabel: isRematch ? "Rematch Pending" : "Challenge Pending",
          actionable: isIncoming,
          href: parentGameId
            ? `/game/${parentGameId}?rematch=${challenge._id}`
            : `/play?challengeId=${challenge._id}`,
          ctaLabel: isIncoming ? "Respond" : "View Challenge",
          expiresAt,
          challengeId: challenge._id,
          gameId: null,
          parentGameId,
          friendshipId: null,
          stake: challenge.stake ?? 0,
          timeControlKey: challenge.timeControlKey ?? null,
          isIncomingChallenge: isIncoming,
          isIncomingFriendRequest: false,
        };
      }

      if (challenge.status === "expired") {
        return {
          kind,
          status: "expired",
          statusLabel: "Expired",
          actionable: false,
          href: null,
          ctaLabel: null,
          expiresAt,
          challengeId: challenge._id,
          gameId: null,
          parentGameId,
          friendshipId: null,
          stake: challenge.stake ?? 0,
          timeControlKey: challenge.timeControlKey ?? null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }

      if (challenge.status === "declined") {
        return {
          kind,
          status: "declined",
          statusLabel: "Declined",
          actionable: false,
          href: null,
          ctaLabel: null,
          expiresAt,
          challengeId: challenge._id,
          gameId: null,
          parentGameId,
          friendshipId: null,
          stake: challenge.stake ?? 0,
          timeControlKey: challenge.timeControlKey ?? null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }

      if (challenge.status === "cancelled") {
        return {
          kind,
          status: "cancelled",
          statusLabel: "Cancelled",
          actionable: false,
          href: null,
          ctaLabel: null,
          expiresAt,
          challengeId: challenge._id,
          gameId: null,
          parentGameId,
          friendshipId: null,
          stake: challenge.stake ?? 0,
          timeControlKey: challenge.timeControlKey ?? null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }

      // challenge.status === "accepted"
      const game = challenge.gameId ? await ctx.db.get("games", challenge.gameId) : null;
      if (!game) {
        return {
          kind: "game",
          status: "unavailable",
          statusLabel: "Match Unavailable",
          actionable: false,
          href: null,
          ctaLabel: null,
          expiresAt,
          challengeId: challenge._id,
          gameId: challenge.gameId ?? null,
          parentGameId,
          friendshipId: null,
          stake: challenge.stake ?? 0,
          timeControlKey: challenge.timeControlKey ?? null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }

      const live = isGameLive(game);
      return {
        kind: "game",
        status: live ? "game_active" : "game_finished",
        statusLabel: live ? "Match Live" : "Match Ended",
        actionable: live,
        href: `/game/${game._id}`,
        ctaLabel: live ? "Join Game" : "View Replay",
        expiresAt: null,
        challengeId: challenge._id,
        gameId: game._id,
        parentGameId,
        friendshipId: null,
        stake: challenge.stake ?? 0,
        timeControlKey: challenge.timeControlKey ?? null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      };
    }

    // No active challenge record resolved — check accepted direct game link or classify cleanly
    if (notif.type === "challenge_accepted" || notif.type === "rematch_accepted") {
      const gameIdStr = notif.gameId ?? parts.gamePathId;
      const gid = gameIdStr ? ctx.db.normalizeId("games", gameIdStr) : null;
      const game = gid ? await ctx.db.get("games", gid) : null;
      if (!game) {
        return {
          kind: "game",
          status: "unavailable",
          statusLabel: "Match Unavailable",
          actionable: false,
          href: null,
          ctaLabel: null,
          expiresAt: null,
          challengeId: null,
          gameId: null,
          parentGameId: notif.parentGameId ?? null,
          friendshipId: null,
          stake: null,
          timeControlKey: null,
          isIncomingChallenge: false,
          isIncomingFriendRequest: false,
        };
      }
      const live = isGameLive(game);
      return {
        kind: "game",
        status: live ? "game_active" : "game_finished",
        statusLabel: live ? "Match Live" : "Match Ended",
        actionable: live,
        href: `/game/${game._id}`,
        ctaLabel: live ? "Join Game" : "View Replay",
        expiresAt: null,
        challengeId: null,
        gameId: game._id,
        parentGameId: notif.parentGameId ?? null,
        friendshipId: null,
        stake: game.stake ?? null,
        timeControlKey: game.timeControlKey ?? null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      };
    }

    if (notif.type === "challenge_declined" || notif.type === "rematch_declined") {
      return {
        kind,
        status: "declined",
        statusLabel: "Declined",
        actionable: false,
        href: null,
        ctaLabel: null,
        expiresAt: null,
        challengeId: null,
        gameId: null,
        parentGameId: notif.parentGameId ?? null,
        friendshipId: null,
        stake: null,
        timeControlKey: null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      };
    }

    if (notif.type === "challenge_expired") {
      return {
        kind,
        status: "expired",
        statusLabel: "Expired",
        actionable: false,
        href: null,
        ctaLabel: null,
        expiresAt: notif.expiresAt ?? notif.createdAt + CHALLENGE_TIMEOUT_MS,
        challengeId: null,
        gameId: null,
        parentGameId: notif.parentGameId ?? null,
        friendshipId: null,
        stake: null,
        timeControlKey: null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      };
    }

    // Legacy challenge/rematch notification without any matching active/pending challenge
    return {
      kind,
      status: "expired",
      statusLabel: "Expired",
      actionable: false,
      href: null,
      ctaLabel: null,
      expiresAt: notif.expiresAt ?? notif.createdAt + CHALLENGE_TIMEOUT_MS,
      challengeId: null,
      gameId: null,
      parentGameId: notif.parentGameId ?? (parts.gamePathId ? ctx.db.normalizeId("games", parts.gamePathId) : null),
      friendshipId: null,
      stake: null,
      timeControlKey: null,
      isIncomingChallenge: false,
      isIncomingFriendRequest: false,
    };
  }

  // Generic system notification
  const safeHref =
    notif.link && notif.link.startsWith("/") && !isDisabledRoute(parts.path)
      ? notif.link
      : null;

  return {
    kind: "system",
    status: "info",
    statusLabel: "Update",
    actionable: Boolean(safeHref),
    href: safeHref,
    ctaLabel: safeHref ? "Open" : null,
    expiresAt: notif.expiresAt ?? null,
    challengeId: null,
    gameId: null,
    parentGameId: null,
    friendshipId: null,
    stake: null,
    timeControlKey: null,
    isIncomingChallenge: false,
    isIncomingFriendRequest: false,
  };
}

/** Convex Action capable of dispatching transactional email notifications */
export const sendEmailAction = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    title: v.string(),
    message: v.string(),
    link: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      console.log(`[Email Mock Log] To: ${args.to} | Subject: ${args.subject} | RESEND_API_KEY not configured`);
      return;
    }

    try {
      const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://abaychess.com").replace(/\/$/, "");
      const targetUrl = args.link
        ? args.link.startsWith("http")
          ? args.link
          : `${baseUrl}${args.link.startsWith("/") ? "" : "/"}${args.link}`
        : "";
      const safeTitle = escapeEmailHtml(args.title);
      const safeMessage = escapeEmailHtml(args.message);
      const safeHref = targetUrl ? escapeEmailHtml(targetUrl) : "";

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Abay Chess <onboarding@resend.dev>",
          to: args.to,
          subject: args.subject,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 16px; border: 1px solid #334155;">
              <h2 style="color: #10b981; margin-top: 0; font-size: 20px;">${safeTitle}</h2>
              <p style="font-size: 15px; line-height: 1.6; color: #cbd5e1; margin-bottom: 20px;">${safeMessage}</p>
              ${safeHref ? `<a href="${safeHref}" style="display: inline-block; background: #10b981; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; font-size: 14px;">View Details</a>` : ""}
              <hr style="border: 0; border-top: 1px solid #334155; margin: 24px 0;" />
              <p style="font-size: 12px; color: #64748b; margin: 0;">Abay Chess Platform · Fair play, instant Ethiopian escrow</p>
            </div>
          `,
        }),
      });

      if (!res.ok) {
        const errorBody = await res.text();
        console.error("[Resend Delivery Error]", res.status, errorBody);
      }
    } catch (err) {
      console.error("[Email Notification Failed]", err);
    }
  },
});

export const getMyNotifications = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const limit = Math.min(Math.max(1, args.limit ?? 30), 50);
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
      .order("desc")
      .take(limit);

    return await Promise.all(
      notifications.map(async (n) => ({
        ...n,
        resolved: await resolveNotificationState(ctx, n, player._id),
      })),
    );
  },
});

export const getMyNotificationsPaginated = query({
  args: {
    filter: v.optional(
      v.union(
        v.literal("all"),
        v.literal("unread"),
        v.literal("challenges"),
        v.literal("finance"),
        v.literal("social"),
      ),
    ),
    cursor: v.optional(v.union(v.string(), v.null())),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pageSize = clampPageSize(args.pageSize);
    const player = await optionalPlayer(ctx);
    if (!player) {
      return buildCursorPage({
        items: [],
        page: 1,
        pageSize,
        totalCount: 0,
        continueCursor: null,
        isDone: true,
      });
    }

    const filter = args.filter ?? "all";
    if (filter === "all") {
      const [pageResult, totalRows] = await Promise.all([
        ctx.db
          .query("notifications")
          .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
          .order("desc")
          .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
        ctx.db
          .query("notifications")
          .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
          .take(MAX_COUNT_SCAN),
      ]);
      const items = await Promise.all(
        pageResult.page.map(async (n) => ({
          ...n,
          resolved: await resolveNotificationState(ctx, n, player._id),
        })),
      );
      return buildCursorPage({
        items,
        page: args.page,
        pageSize,
        totalCount: totalRows.length,
        continueCursor: pageResult.isDone ? null : pageResult.continueCursor,
        isDone: pageResult.isDone,
      });
    }

    const rawRows =
      filter === "unread"
        ? await ctx.db
            .query("notifications")
            .withIndex("by_userId_and_read", (q) => q.eq("userId", player._id).eq("read", false))
            .order("desc")
            .take(MAX_COUNT_SCAN)
        : (
            await ctx.db
              .query("notifications")
              .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
              .order("desc")
              .take(MAX_COUNT_SCAN)
          ).filter((n) => {
            if (filter === "challenges") {
              return n.type.startsWith("challenge_") || n.type.startsWith("rematch_");
            }
            if (filter === "finance") {
              return (
                n.type.startsWith("deposit_") ||
                n.type.startsWith("withdrawal_") ||
                n.type.startsWith("chapa_")
              );
            }
            if (filter === "social") return n.type.startsWith("friend_");
            return true;
          });

    const paged = buildOffsetPage(rawRows, args.page, pageSize);
    const items = await Promise.all(
      paged.items.map(async (n) => ({
        ...n,
        resolved: await resolveNotificationState(ctx, n, player._id),
      })),
    );
    return {
      ...paged,
      items,
    };
  },
});

export const getUnreadCount = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return 0;
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_read", (q) => q.eq("userId", player._id).eq("read", false))
      .take(NOTIFICATION_BATCH_LIMIT);

    return unread.length;
  },
});

/**
 * Server-authoritative notification open handler.
 * Validates underlying entity state, atomically expires stale challenges (refunding locked stake),
 * marks the notification read, and returns a deterministic destination/status instead of freezing.
 */
export const openNotification = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) {
      return {
        outcome: "unavailable" as const,
        href: null,
        message: "This notification is no longer available.",
      };
    }
    if (notif.userId !== player._id) throw new Error("unauthorized-notification");

    if (!notif.read) {
      await ctx.db.patch(notif._id, { read: true });
    }

    const now = Date.now();

    if (notif.type.startsWith("challenge_") || notif.type.startsWith("rematch_")) {
      const challenge = await resolveChallengeForNotification(ctx, notif, player._id);
      if (challenge && challenge.status === "pending") {
        const expired = await expireChallengeIfStale(ctx, challenge, now);
        if (expired) {
          return {
            outcome: "expired" as const,
            href: null,
            message: challenge.parentGameId
              ? "This rematch request has expired and cannot be accepted."
              : "This game invitation has expired and cannot be accepted.",
          };
        }
      }
    }

    const resolution = await resolveNotificationState(ctx, notif, player._id);

    if (resolution.status === "expired") {
      return {
        outcome: "expired" as const,
        href: null,
        message:
          resolution.kind === "rematch"
            ? "This rematch request has expired."
            : "This game invitation has expired.",
      };
    }
    if (resolution.status === "declined") {
      return {
        outcome: "declined" as const,
        href: null,
        message: "This request was declined.",
      };
    }
    if (resolution.status === "cancelled") {
      return {
        outcome: "cancelled" as const,
        href: null,
        message: "This invitation was cancelled.",
      };
    }
    if (resolution.status === "unavailable") {
      return {
        outcome: "unavailable" as const,
        href: null,
        message: "This item or feature is currently unavailable.",
      };
    }
    if (resolution.status === "game_finished") {
      return {
        outcome: "game_finished" as const,
        href: resolution.href,
        message: "This match has already ended. Opening match replay.",
      };
    }

    return {
      outcome: "ready" as const,
      href: resolution.href,
      message: null,
    };
  },
});

/**
 * Respond (accept/decline) to a challenge or rematch directly from a notification,
 * enforcing atomic expiration & stake escrow checks.
 */
export const respondToChallengeNotification = mutation({
  args: {
    notificationId: v.id("notifications"),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) {
      return {
        outcome: "unavailable" as const,
        gameId: null as Id<"games"> | null,
        message: "This invitation notification no longer exists.",
      };
    }
    if (notif.userId !== player._id) throw new Error("unauthorized-notification");

    if (!notif.read) {
      await ctx.db.patch(notif._id, { read: true });
    }

    const now = Date.now();
    const challenge = await resolveChallengeForNotification(ctx, notif, player._id);
    if (!challenge) {
      return {
        outcome: "unavailable" as const,
        gameId: null as Id<"games"> | null,
        message: "This invitation has expired or is no longer available.",
      };
    }

    if (challenge.status === "pending") {
      const expired = await expireChallengeIfStale(ctx, challenge, now);
      if (expired) {
        return {
          outcome: "expired" as const,
          gameId: null as Id<"games"> | null,
          message: challenge.parentGameId
            ? "This rematch request has expired and cannot be accepted."
            : "This game invitation has expired and cannot be accepted.",
        };
      }

      const result = await respondToChallengeCore(ctx, player, challenge, args.accept, now);
      if (result.status === "accepted") {
        return {
          outcome: "accepted" as const,
          gameId: result.gameId,
          message: "Match ready! Joining board...",
        };
      }
      return {
        outcome: "declined" as const,
        gameId: null as Id<"games"> | null,
        message: "Invitation declined.",
      };
    }

    if (challenge.status === "expired") {
      return {
        outcome: "expired" as const,
        gameId: null as Id<"games"> | null,
        message: "This invitation has already expired.",
      };
    }
    if (challenge.status === "declined") {
      return {
        outcome: "declined" as const,
        gameId: null as Id<"games"> | null,
        message: "This invitation was already declined.",
      };
    }
    if (challenge.status === "cancelled") {
      return {
        outcome: "cancelled" as const,
        gameId: null as Id<"games"> | null,
        message: "The sender cancelled this invitation.",
      };
    }

    const game = challenge.gameId ? await ctx.db.get("games", challenge.gameId) : null;
    if (!game) {
      return {
        outcome: "unavailable" as const,
        gameId: null as Id<"games"> | null,
        message: "Match record is unavailable.",
      };
    }

    return {
      outcome: isGameLive(game) ? ("game_active" as const) : ("game_finished" as const),
      gameId: game._id,
      message: isGameLive(game)
        ? "This match is already active."
        : "This match has already finished.",
    };
  },
});

export const respondToFriendNotification = mutation({
  args: {
    notificationId: v.id("notifications"),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) {
      return { outcome: "unavailable" as const, message: "Friend request notification removed." };
    }
    if (notif.userId !== player._id) throw new Error("unauthorized-notification");

    if (!notif.read) {
      await ctx.db.patch(notif._id, { read: true });
    }

    const friendship = await resolveFriendshipForNotification(ctx, notif, player._id);
    if (!friendship || friendship.recipientId !== player._id) {
      return { outcome: "unavailable" as const, message: "This friend request is no longer active." };
    }
    if (friendship.status !== "pending") {
      return {
        outcome: friendship.status === "accepted" ? ("accepted" as const) : ("declined" as const),
        message:
          friendship.status === "accepted"
            ? "You are already friends."
            : "This friend request was already responded to.",
      };
    }

    const now = Date.now();
    if (args.accept) {
      await ctx.db.patch(friendship._id, { status: "accepted", updatedAt: now });
      await createNotification(ctx, {
        userId: friendship.requesterId,
        type: "friend_accepted",
        title: "Friend Request Accepted",
        message: `${player.username} accepted your friend request`,
        link: `/profile/${encodeURIComponent(player.username)}`,
        friendshipId: friendship._id,
        actionKind: "system",
      });
      return { outcome: "accepted" as const, message: "Friend request accepted!" };
    }

    await ctx.db.patch(friendship._id, { status: "rejected", updatedAt: now });
    return { outcome: "declined" as const, message: "Friend request declined." };
  },
});

export const markAsRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) return;
    if (notif.userId !== player._id) throw new Error("unauthorized-notification");

    await ctx.db.patch(args.notificationId, {
      read: true,
    });
  },
});

export const markAllAsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const player = await requirePlayer(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_read", (q) => q.eq("userId", player._id).eq("read", false))
      .take(NOTIFICATION_BATCH_LIMIT);

    for (const notif of unread) {
      await ctx.db.patch(notif._id, {
        read: true,
      });
    }
  },
});

export const clearAll = mutation({
  args: {},
  handler: async (ctx) => {
    const player = await requirePlayer(ctx);
    const notifications = await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .take(NOTIFICATION_BATCH_LIMIT);

    for (const notif of notifications) {
      await ctx.db.delete(notif._id);
    }
  },
});

export const deleteNotification = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) return;
    if (notif.userId !== player._id) throw new Error("unauthorized-notification");

    await ctx.db.delete(args.notificationId);
  },
});
