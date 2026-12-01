// convex/lib/challengeLifecycle.ts
// Shared server-authoritative challenge & rematch expiration/refund/response helpers.

import { Chess } from "chess.js";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { postLedgerEntry } from "../ledger";
import { recordGameCreatedInStats } from "../stats";
import { COMMISSION_RATE, DEFAULT_FEN } from "./constants";
import { findActiveGame } from "./games";
import { createNotification } from "./notify";
import { classifyOnline, parseTimeControlKey } from "./timeControl";

export const CHALLENGE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

export function getChallengeExpiresAt(challenge: {
  createdAt: number;
  expiresAt?: number | null;
}): number {
  return challenge.expiresAt ?? challenge.createdAt + CHALLENGE_TIMEOUT_MS;
}

export async function refundChallengeStake(
  ctx: MutationCtx,
  challenge: Doc<"challenges">,
  idempotencyKey: string,
  description: string,
  now: number,
): Promise<void> {
  const stake = challenge.stake ?? 0;
  if (stake <= 0) return;

  const fromWallet = await ctx.db
    .query("wallets")
    .withIndex("by_userId", (q) => q.eq("userId", challenge.fromId))
    .unique();
  if (!fromWallet) return;

  const stakeSantims = Math.round(stake * 100);
  const avail =
    fromWallet.availableSantims ?? Math.round(fromWallet.availableBalance * 100);
  const locked =
    fromWallet.lockedSantims ?? Math.round(fromWallet.lockedBalance * 100);
  const refundSantims = Math.min(locked, stakeSantims);
  if (refundSantims <= 0) return;

  const newAvail = avail + refundSantims;
  const newLocked = Math.max(0, locked - refundSantims);

  await postLedgerEntry(ctx, {
    userId: challenge.fromId,
    walletId: fromWallet._id,
    entryType: "match_unlock",
    amountSantims: refundSantims,
    balanceAfterSantims: newAvail,
    lockedAfterSantims: newLocked,
    referenceType: "match",
    referenceId: `challenge_${challenge._id}`,
    idempotencyKey,
    description,
    now,
  });

  await ctx.db.patch(fromWallet._id, {
    availableSantims: newAvail,
    availableBalance: newAvail / 100,
    lockedSantims: newLocked,
    lockedBalance: newLocked / 100,
    updatedAt: now,
  });
}

/**
 * Transitions a pending challenge/rematch past its expiration timestamp into
 * `"expired"` and refunds any locked sender stake idempotently.
 */
export async function expireChallengeIfStale(
  ctx: MutationCtx,
  challenge: Doc<"challenges">,
  now: number,
): Promise<boolean> {
  if (challenge.status !== "pending") return challenge.status === "expired";
  if (now <= getChallengeExpiresAt(challenge)) return false;

  const stake = challenge.stake ?? 0;
  await refundChallengeStake(
    ctx,
    challenge,
    `challenge_expire_refund_${challenge._id}`,
    `Challenge expired stake refund (${stake} ETB)`,
    now,
  );

  await ctx.db.patch(challenge._id, {
    status: "expired",
    respondedAt: now,
  });

  return true;
}

export async function respondToChallengeCore(
  ctx: MutationCtx,
  player: Doc<"players">,
  challenge: Doc<"challenges">,
  accept: boolean,
  now: number,
): Promise<{ status: "accepted"; gameId: Id<"games"> } | { status: "declined" }> {
  if (accept && player.isFairPlayBanned) throw new Error("account-banned-fair-play");
  if (challenge.toId !== player._id) throw new Error("unauthorized-challenge");
  if (challenge.status !== "pending") throw new Error("challenge-not-pending");

  const stake = challenge.stake ?? 0;
  const isRematch = Boolean(challenge.parentGameId);

  if (now > getChallengeExpiresAt(challenge)) {
    await expireChallengeIfStale(ctx, challenge, now);
    throw new Error("challenge-expired");
  }

  if (!accept) {
    await refundChallengeStake(
      ctx,
      challenge,
      `challenge_decline_refund_${challenge._id}`,
      `Challenge declined stake refund (${stake} ETB)`,
      now,
    );

    await ctx.db.patch(challenge._id, {
      status: "declined",
      respondedAt: now,
    });

    await createNotification(ctx, {
      userId: challenge.fromId,
      type: isRematch ? "rematch_declined" : "challenge_declined",
      title: isRematch ? "Rematch Declined" : "Challenge Declined",
      message: `${player.username} declined your ${isRematch ? "rematch offer" : "challenge"}.${stake > 0 ? ` Your stake of ${stake} ETB has been refunded to your wallet.` : ""}`,
      link: challenge.parentGameId ? `/game/${challenge.parentGameId}` : "/play",
      actionKind: isRematch ? "rematch" : "challenge",
      challengeId: challenge._id,
      parentGameId: challenge.parentGameId,
    });

    return { status: "declined" };
  }

  const [myActive, challengerActive] = await Promise.all([
    findActiveGame(ctx, player._id),
    findActiveGame(ctx, challenge.fromId),
  ]);
  if (myActive || challengerActive) {
    throw new Error("opponent-in-active-match");
  }

  if (stake > 0) {
    const receiverWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();

    if (!receiverWallet) throw new Error("wallet-not-found");
    if (receiverWallet.status === "frozen") throw new Error("wallet-is-frozen");
    if (receiverWallet.stakingRestricted) throw new Error("wallet-restricted");

    const stakeSantims = stake * 100;
    const currentAvail = receiverWallet.availableSantims ?? Math.round(receiverWallet.availableBalance * 100);
    const currentLocked = receiverWallet.lockedSantims ?? Math.round(receiverWallet.lockedBalance * 100);

    if (currentAvail < stakeSantims) {
      throw new Error("insufficient-funds");
    }

    const newAvail = currentAvail - stakeSantims;
    const newLocked = currentLocked + stakeSantims;

    await postLedgerEntry(ctx, {
      userId: player._id,
      walletId: receiverWallet._id,
      entryType: "match_lock",
      amountSantims: stakeSantims,
      balanceAfterSantims: newAvail,
      lockedAfterSantims: newLocked,
      referenceType: "match",
      referenceId: `challenge_in_${challenge._id}`,
      idempotencyKey: `challenge_accept_lock_${player._id}_${challenge._id}`,
      description: `Challenge accepted stake lock (${stake} ETB)`,
      now,
    });

    await ctx.db.patch(receiverWallet._id, {
      availableSantims: newAvail,
      availableBalance: newAvail / 100,
      lockedSantims: newLocked,
      lockedBalance: newLocked / 100,
      updatedAt: now,
    });
  }

  let whiteId: Id<"players">;
  let blackId: Id<"players">;
  if (challenge.parentGameId && challenge.previousWhiteId && challenge.previousBlackId) {
    whiteId = challenge.previousBlackId;
    blackId = challenge.previousWhiteId;
  } else if (challenge.preferredColor === "white") {
    whiteId = challenge.fromId;
    blackId = player._id;
  } else if (challenge.preferredColor === "black") {
    whiteId = player._id;
    blackId = challenge.fromId;
  } else {
    const callerIsWhite = Math.random() < 0.5;
    whiteId = callerIsWhite ? player._id : challenge.fromId;
    blackId = callerIsWhite ? challenge.fromId : player._id;
  }

  const escrowFields =
    stake > 0
      ? {
          stake,
          escrowTotal: stake * 2,
          commission: Math.round(stake * 2 * COMMISSION_RATE),
          payout: Math.round(stake * 2 * (1 - COMMISSION_RATE)),
          escrowSettled: false,
        }
      : {};

  let timeControlFields = {};
  if (challenge.timeControlKey && challenge.timeControlKey !== "unlimited") {
    const tc = parseTimeControlKey(challenge.timeControlKey);
    timeControlFields = {
      timeControlKey: challenge.timeControlKey,
      baseTimeMs: tc.baseTimeMs,
      incrementMs: tc.incrementMs,
      delayMs: tc.delayMs,
      timeCategory: classifyOnline(tc),
      clockMode: "fischer",
      whiteTimeMs: tc.baseTimeMs,
      blackTimeMs: tc.baseTimeMs,
      lastTickAt: now,
      clockVersion: 0,
      firstMoveDeadlineAt: now + 60000,
    };
  }

  const startPgn = new Chess().pgn();
  const gamePayload = {
    whiteId,
    blackId,
    mode: "online" as const,
    fen: DEFAULT_FEN,
    moves: [],
    pgn: startPgn,
    turn: "w" as const,
    status: "active" as const,
    rated: true,
    undoCount: 0,
    hintsUsed: 0,
    spectatorCount: 0,
    createdAt: now,
    lastMoveAt: now,
    ...escrowFields,
    ...timeControlFields,
  };
  const gameId = await ctx.db.insert("games", gamePayload);
  await recordGameCreatedInStats(ctx, gamePayload, gameId);

  await ctx.db.insert("presence", {
    gameId,
    playerId: whiteId,
    role: "w",
    lastSeen: now,
  });
  await ctx.db.insert("presence", {
    gameId,
    playerId: blackId,
    role: "b",
    lastSeen: now,
  });

  await ctx.db.patch(challenge._id, {
    status: "accepted",
    gameId,
    respondedAt: now,
  });

  await createNotification(ctx, {
    userId: challenge.fromId,
    type: isRematch ? "rematch_accepted" : "challenge_accepted",
    title: isRematch ? "Rematch Accepted! ⚔️" : "Challenge Accepted! ⚔️",
    message: `${player.username} accepted your ${isRematch ? "rematch" : "challenge"}! Game is starting.`,
    link: `/game/${gameId}`,
    actionKind: "game",
    challengeId: challenge._id,
    gameId,
    parentGameId: challenge.parentGameId,
  });

  return { gameId, status: "accepted" };
}
