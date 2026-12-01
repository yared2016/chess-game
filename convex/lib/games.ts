// convex/lib/games.ts
//
// Shared game helpers: participation, display names, and the single `finalizeGame`
// that every terminal path (checkmate, resign, draw agreement, abandonment) goes
// through. Ratings are written INSIDE the mutation that finalises the game (FR-49),
// so a client can never observe a finished game with stale ratings.
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Colour, EndReason, Winner } from "./chess";
import {
  AI_DISPLAY_NAME,
  AI_RATING,
  COMMISSION_RATE,
  DEFAULT_LOCAL_PLAYER_TWO_NAME,
  type Difficulty,
} from "./constants";
import { aiRatingDelta, applyDelta, onlineRatings, type Score } from "./elo";
import { postLedgerEntry } from "../ledger";
import { resolvePlatformCommissionPlayer } from "./auth";

export type ViewerRole = "white" | "black" | "local" | "spectator";
export type TerminalGameStatus =
  | "checkmate"
  | "stalemate"
  | "draw"
  | "resigned"
  | "abandoned"
  | "aborted";

/* ---------------------------------------------------------- participation */

/** The colour this player owns on the board, or null when they are not a player. */
export function colourOf(game: Doc<"games">, playerId: Id<"players">): Colour | null {
  if (game.whiteId !== null && game.whiteId === playerId) return "w";
  if (game.blackId !== null && game.blackId === playerId) return "b";
  return null;
}

/** Throws `"not-a-participant"`. In `local` mode the owner counts as white. */
export function requireParticipant(
  game: Doc<"games">,
  playerId: Id<"players">,
): Colour {
  const colour = colourOf(game, playerId);
  if (colour === null) throw new Error("not-a-participant");
  return colour;
}

/**
 * May this player act for `colour`? In `local` mode the owner (whiteId) drives
 * BOTH sides — that is the whole point of pass-and-play (FR-21a).
 */
export function canActAs(
  game: Doc<"games">,
  playerId: Id<"players">,
  colour: Colour,
): boolean {
  if (game.mode === "local") return game.whiteId === playerId;
  return colourOf(game, playerId) === colour;
}

/** Which colour a `local`-mode caller is currently acting for: the side to move. */
export function actingColour(game: Doc<"games">, playerId: Id<"players">): Colour {
  if (game.mode === "local" && game.whiteId === playerId) return game.turn;
  return requireParticipant(game, playerId);
}

export function viewerRole(
  game: Doc<"games">,
  playerId: Id<"players"> | null,
): ViewerRole {
  if (playerId === null) return "spectator";
  if (game.mode === "local") return game.whiteId === playerId ? "local" : "spectator";
  if (game.whiteId === playerId) return "white";
  if (game.blackId === playerId) return "black";
  return "spectator";
}

/** Display name for one side, resolving the AI persona and the local "Player 2". */
export function sideName(
  game: Doc<"games">,
  colour: Colour,
  player: Doc<"players"> | null,
): string {
  if (player !== null) return player.username;
  if (game.mode === "ai" && game.aiColor === colour) {
    return AI_DISPLAY_NAME[(game.difficulty ?? "casual") as Difficulty];
  }
  if (game.mode === "local") {
    return colour === "b"
      ? (game.localPlayerTwoName ?? DEFAULT_LOCAL_PLAYER_TWO_NAME)
      : DEFAULT_LOCAL_PLAYER_TWO_NAME;
  }
  return "Unknown";
}

/* ------------------------------------------------------------ active games */

/**
 * The player's most recent `active` game, or null. Backs both the post-pairing
 * redirect (FR-24) and the "you cannot queue while playing" guard (FR-26).
 *
 * Both (owner, status) indexes are read newest-first and only the head row of each
 * is needed, so the cost is independent of how many games the player has finished.
 */
export async function findActiveGame(
  ctx: QueryCtx | MutationCtx,
  playerId: Id<"players">,
): Promise<Doc<"games"> | null> {
  const asWhite = await ctx.db
    .query("games")
    .withIndex("by_whiteId_and_status", (q) =>
      q.eq("whiteId", playerId).eq("status", "active"),
    )
    .order("desc")
    .first();
  const asBlack = await ctx.db
    .query("games")
    .withIndex("by_blackId_and_status", (q) =>
      q.eq("blackId", playerId).eq("status", "active"),
    )
    .order("desc")
    .first();

  let best: Doc<"games"> | null = null;
  for (const game of [asWhite, asBlack]) {
    if (game === null) continue;
    if (best === null || game.createdAt > best.createdAt) best = game;
  }
  return best;
}

/**
 * FR-26 in both directions: a player may never start a second game, and starting
 * one always takes them out of the matchmaking queue. Every game creator (AI,
 * local) calls this; `queue.join` performs the mirror-image check.
 */
export async function requireFreeToStart(
  ctx: MutationCtx,
  playerId: Id<"players">,
): Promise<void> {
  const active = await findActiveGame(ctx, playerId);
  if (active !== null) throw new Error("already-in-game");

  const queued = await ctx.db
    .query("queue")
    .withIndex("by_playerId", (q) => q.eq("playerId", playerId))
    .unique();
  if (queued !== null) await ctx.db.delete("queue", queued._id);
}

/* -------------------------------------------------------------- finalising */

export interface FinalizeInput {
  status: TerminalGameStatus;
  winner: Winner;
  endReason: EndReason;
}

export interface FinalizeOptions {
  /**
   * Skip ratings AND the W/L/D record: the game did not really happen as far as
   * either player's record is concerned (abandoned by both sides, and the TTL
   * sweep of solo games nobody ever came back to — §C.7).
   */
  skipRatings?: boolean;
  /** Pinned wall clock; mutations get one consistent `Date.now()` per transaction. */
  now?: number;
  /** Extra fields to write in the same patch (e.g. the final `pgn`). */
  extra?: Partial<Omit<Doc<"games">, "_id" | "_creationTime">>;
}

function scoreFor(colour: Colour, winner: Winner): Score {
  if (winner === "draw") return 0.5;
  return winner === colour ? 1 : 0;
}

/**
 * The one place a game ends. Patches the terminal fields, then records the result
 * against the human player(s).
 *
 * Two independent switches, deliberately NOT one (FR-45/FR-48/FR-49, §C.7):
 *
 *  - `game.rated` gates ONLY the Elo change and its `ratingHistory` row. A game with
 *    a take-back "does not affect rating" — it is still a game that was won, lost or
 *    drawn, so `wins/losses/draws` still move. That is what makes the result dialog's
 *    "Won with 2 take-backs" (FR-45) consistent with the profile record;
 *  - `mode === "local"` and `opts.skipRatings` skip BOTH: pass-and-play never counts
 *    (FR-21b), and neither does a game both sides walked away from.
 */
async function creditPlatformCommission(
  ctx: MutationCtx,
  gameId: Id<"games">,
  commissionSantims: number,
  idempotencyKey: string,
  description: string,
  now: number,
): Promise<void> {
  if (commissionSantims <= 0) return;
  const adminPlayer = await resolvePlatformCommissionPlayer(ctx);
  if (!adminPlayer) return;

  let adminWallet = await ctx.db
    .query("wallets")
    .withIndex("by_userId", (q) => q.eq("userId", adminPlayer._id))
    .unique();

  if (!adminWallet) {
    const adminWalletId = await ctx.db.insert("wallets", {
      userId: adminPlayer._id,
      availableBalance: 0,
      availableSantims: 0,
      lockedBalance: 0,
      lockedSantims: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      totalWon: 0,
      totalLost: 0,
      createdAt: now,
      updatedAt: now,
    });
    adminWallet = await ctx.db.get(adminWalletId);
  }
  if (!adminWallet) return;

  const avail =
    adminWallet.availableSantims ?? Math.round(adminWallet.availableBalance * 100);
  const locked =
    adminWallet.lockedSantims ?? Math.round(adminWallet.lockedBalance * 100);
  const newAvail = avail + commissionSantims;

  await postLedgerEntry(ctx, {
    userId: adminPlayer._id,
    walletId: adminWallet._id,
    entryType: "platform_commission",
    amountSantims: commissionSantims,
    balanceAfterSantims: newAvail,
    lockedAfterSantims: locked,
    referenceType: "match",
    referenceId: String(gameId),
    idempotencyKey,
    description,
    now,
  });

  await ctx.db.patch(adminWallet._id, {
    availableSantims: newAvail,
    availableBalance: newAvail / 100,
    updatedAt: now,
  });
}

export async function finalizeGame(
  ctx: MutationCtx,
  game: Doc<"games">,
  end: FinalizeInput,
  opts: FinalizeOptions = {},
): Promise<void> {
  const now = opts.now ?? Date.now();
  await ctx.db.patch("games", game._id, {
    ...opts.extra,
    status: end.status,
    winner: end.winner,
    endReason: end.endReason,
    endedAt: now,
    drawOffer: undefined,
  });

  // ---- Escrow settlement (ETB matches) ----
  const stake = game.stake ?? 0;
  if (stake > 0 && !game.escrowSettled) {
    if (end.winner === "draw") {
      // Mutual draw agreements return 95% per stake (5% platform fee each = 10% of one stake);
      // Ordinary chess draws (stalemate, repetition, 50-move, insufficient) return 100% (0% fee).
      if (game.whiteId !== null && game.blackId !== null) {
        const stakeSantims = Math.round(stake * 100);
        const isMutualAgreement = end.endReason === "agreement";
        const perPlayerCommissionSantims = isMutualAgreement
          ? Math.round(stakeSantims * 0.05)
          : 0;
        const refundSantims = stakeSantims - perPlayerCommissionSantims;
        const commissionSantims = perPlayerCommissionSantims * 2;
        const refundDesc = isMutualAgreement
          ? `Mutual draw refund (95% of ${stake} ETB stake)`
          : "Match draw refund";

        for (const playerId of [game.whiteId, game.blackId]) {
          const wallet = await ctx.db
            .query("wallets")
            .withIndex("by_userId", (q) => q.eq("userId", playerId))
            .unique();
          if (!wallet) continue;

          const avail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
          const locked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);
          const newAvail = avail + refundSantims;
          const newLocked = Math.max(0, locked - stakeSantims);

          await postLedgerEntry(ctx, {
            userId: playerId,
            walletId: wallet._id,
            entryType: "match_unlock",
            amountSantims: refundSantims,
            balanceAfterSantims: newAvail,
            lockedAfterSantims: newLocked,
            referenceType: "match",
            referenceId: String(game._id),
            idempotencyKey: `draw_refund_${playerId}_${game._id}`,
            description: refundDesc,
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

        if (commissionSantims > 0) {
          await ctx.db.insert("commissions", {
            gameId: game._id,
            amount: commissionSantims / 100,
            transferred: false,
            createdAt: now,
          });

          await creditPlatformCommission(
            ctx,
            game._id,
            commissionSantims,
            `platform_commission_draw_${game._id}`,
            `Mutual draw commission for game ${game._id} (${commissionSantims / 100} ETB)`,
            now,
          );
        }
      }
    } else {
      // Winner takes gross pot minus platform commission
      const winnerId = end.winner === "w" ? game.whiteId : game.blackId;
      const loserId = end.winner === "w" ? game.blackId : game.whiteId;
      if (winnerId !== null && loserId !== null) {
        const stakeSantims = Math.round(stake * 100);
        const totalPoolSantims = stakeSantims * 2;
        const commissionSantims = Math.round(totalPoolSantims * COMMISSION_RATE);
        const payoutSantims = totalPoolSantims - commissionSantims;

        // 1. Settle Loser
        const loserWallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", loserId))
          .unique();
        if (loserWallet) {
          const avail = loserWallet.availableSantims ?? Math.round(loserWallet.availableBalance * 100);
          const locked = loserWallet.lockedSantims ?? Math.round(loserWallet.lockedBalance * 100);
          const newLocked = Math.max(0, locked - stakeSantims);

          await postLedgerEntry(ctx, {
            userId: loserId,
            walletId: loserWallet._id,
            entryType: "match_loss",
            amountSantims: stakeSantims,
            balanceAfterSantims: avail,
            lockedAfterSantims: newLocked,
            referenceType: "match",
            referenceId: String(game._id),
            idempotencyKey: `match_loss_${loserId}_${game._id}`,
            description: `Match defeat stake debit (${stake} ETB)`,
            now,
          });

          await ctx.db.patch(loserWallet._id, {
            lockedSantims: newLocked,
            lockedBalance: newLocked / 100,
            totalLost: loserWallet.totalLost + stake,
            updatedAt: now,
          });
        }

        // 2. Settle Winner
        const winnerWallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", winnerId))
          .unique();
        if (winnerWallet) {
          const avail = winnerWallet.availableSantims ?? Math.round(winnerWallet.availableBalance * 100);
          const locked = winnerWallet.lockedSantims ?? Math.round(winnerWallet.lockedBalance * 100);
          const newLocked = Math.max(0, locked - stakeSantims);
          const newAvail = avail + payoutSantims;

          await postLedgerEntry(ctx, {
            userId: winnerId,
            walletId: winnerWallet._id,
            entryType: "match_payout",
            amountSantims: payoutSantims,
            balanceAfterSantims: newAvail,
            lockedAfterSantims: newLocked,
            referenceType: "match",
            referenceId: String(game._id),
            idempotencyKey: `match_payout_${winnerId}_${game._id}`,
            description: `Match victory payout (${payoutSantims / 100} ETB net)`,
            now,
          });

          await ctx.db.patch(winnerWallet._id, {
            availableSantims: newAvail,
            availableBalance: newAvail / 100,
            lockedSantims: newLocked,
            lockedBalance: newLocked / 100,
            totalWon: winnerWallet.totalWon + payoutSantims / 100,
            updatedAt: now,
          });
        }

        // 3. Log commission in commissions table
        await ctx.db.insert("commissions", {
          gameId: game._id,
          amount: commissionSantims / 100,
          transferred: false,
          createdAt: now,
        });

        // 4. Credit commission strictly to platform owner/admin wallet with ledger record
        await creditPlatformCommission(
          ctx,
          game._id,
          commissionSantims,
          `platform_commission_${game._id}`,
          `Match commission for game ${game._id} (${commissionSantims / 100} ETB)`,
          now,
        );
      }
    }
    // Mark escrow as settled
    await ctx.db.patch(game._id, { escrowSettled: true });
  }

  if (opts.skipRatings === true) return;
  if (game.mode === "local") return;
  if (game.mode === "online") {
    await finalizeOnline(ctx, game, end.winner, now, game.rated);
    await settleTournamentMatchOnGameEnd(ctx, game._id, end.winner, now);
  } else if (game.mode === "ai") {
    await finalizeAi(ctx, game, end.winner, now, game.rated);
  }
}

async function settleTournamentMatchOnGameEnd(
  ctx: MutationCtx,
  gameId: Id<"games">,
  winner: Winner,
  now: number,
): Promise<void> {
  const match = await ctx.db
    .query("tournamentMatches")
    .withIndex("by_gameId", (q) => q.eq("gameId", gameId))
    .first();
  if (!match || match.status === "completed") return;

  const [whitePart, blackPart] = await Promise.all([
    ctx.db
      .query("tournamentParticipants")
      .withIndex("by_tournamentId_and_playerId", (q) =>
        q.eq("tournamentId", match.tournamentId).eq("playerId", match.whiteId),
      )
      .first(),
    ctx.db
      .query("tournamentParticipants")
      .withIndex("by_tournamentId_and_playerId", (q) =>
        q.eq("tournamentId", match.tournamentId).eq("playerId", match.blackId),
      )
      .first(),
  ]);

  const isDraw = winner === "draw";
  const whiteWon = winner === "w";
  const blackWon = winner === "b";
  let pointsWhite = 0;
  let pointsBlack = 0;

  if (whitePart) {
    if (whiteWon) {
      pointsWhite = whitePart.streak >= 2 ? 3 : 2;
      await ctx.db.patch(whitePart._id, {
        score: whitePart.score + pointsWhite,
        gamesPlayed: whitePart.gamesPlayed + 1,
        wins: whitePart.wins + 1,
        streak: whitePart.streak + 1,
        activeGameId: undefined,
      });
    } else if (isDraw) {
      pointsWhite = 1;
      await ctx.db.patch(whitePart._id, {
        score: whitePart.score + 1,
        gamesPlayed: whitePart.gamesPlayed + 1,
        draws: whitePart.draws + 1,
        streak: 0,
        activeGameId: undefined,
      });
    } else {
      await ctx.db.patch(whitePart._id, {
        gamesPlayed: whitePart.gamesPlayed + 1,
        losses: whitePart.losses + 1,
        streak: 0,
        activeGameId: undefined,
      });
    }
  }

  if (blackPart) {
    if (blackWon) {
      pointsBlack = blackPart.streak >= 2 ? 3 : 2;
      await ctx.db.patch(blackPart._id, {
        score: blackPart.score + pointsBlack,
        gamesPlayed: blackPart.gamesPlayed + 1,
        wins: blackPart.wins + 1,
        streak: blackPart.streak + 1,
        activeGameId: undefined,
      });
    } else if (isDraw) {
      pointsBlack = 1;
      await ctx.db.patch(blackPart._id, {
        score: blackPart.score + 1,
        gamesPlayed: blackPart.gamesPlayed + 1,
        draws: blackPart.draws + 1,
        streak: 0,
        activeGameId: undefined,
      });
    } else {
      await ctx.db.patch(blackPart._id, {
        gamesPlayed: blackPart.gamesPlayed + 1,
        losses: blackPart.losses + 1,
        streak: 0,
        activeGameId: undefined,
      });
    }
  }

  await ctx.db.patch(match._id, {
    status: "completed",
    winnerId: whiteWon ? match.whiteId : blackWon ? match.blackId : null,
    pointsWhite,
    pointsBlack,
    completedAt: now,
  });
}

async function finalizeOnline(
  ctx: MutationCtx,
  game: Doc<"games">,
  winner: Winner,
  now: number,
  rated: boolean,
): Promise<void> {
  const { whiteId, blackId } = game;
  if (whiteId === null || blackId === null) return;
  const white = await ctx.db.get("players", whiteId);
  const black = await ctx.db.get("players", blackId);
  if (white === null || black === null) return;

  const { whiteDelta, blackDelta } = rated
    ? onlineRatings(white.ratingHuman, black.ratingHuman, winner)
    : { whiteDelta: 0, blackDelta: 0 };
  const args = { gameId: game._id, now, rated } as const;
  await applyResult(ctx, white, "human", whiteDelta, scoreFor("w", winner), args);
  await applyResult(ctx, black, "human", blackDelta, scoreFor("b", winner), args);
}

async function finalizeAi(
  ctx: MutationCtx,
  game: Doc<"games">,
  winner: Winner,
  now: number,
  rated: boolean,
): Promise<void> {
  const humanId = game.whiteId ?? game.blackId;
  if (humanId === null) return;
  const humanColour: Colour = game.whiteId !== null ? "w" : "b";
  const human = await ctx.db.get("players", humanId);
  if (human === null) return;

  const difficulty = (game.difficulty ?? "casual") as Difficulty;
  const score = scoreFor(humanColour, winner);
  const delta = rated
    ? aiRatingDelta(human.ratingAi, AI_RATING[difficulty], score)
    : 0;
  await applyResult(ctx, human, "ai", delta, score, {
    gameId: game._id,
    now,
    rated,
  });
}

interface ApplyResultArgs {
  gameId: Id<"games">;
  now: number;
  /** false → count the W/L/D only; leave every rating and `ratingHistory` alone. */
  rated: boolean;
}

async function applyResult(
  ctx: MutationCtx,
  player: Doc<"players">,
  pool: "human" | "ai",
  delta: number,
  score: Score,
  { gameId, now, rated }: ApplyResultArgs,
): Promise<void> {
  const record = {
    wins: player.wins + (score === 1 ? 1 : 0),
    losses: player.losses + (score === 0 ? 1 : 0),
    draws: player.draws + (score === 0.5 ? 1 : 0),
    updatedAt: now,
  };

  // FR-49: a take-back unrates the game, not the result. The record moves, the
  // three ratings do not, and no sparkline point is written.
  if (!rated) {
    await ctx.db.patch("players", player._id, record);
    return;
  }

  const before = pool === "human" ? player.ratingHuman : player.ratingAi;
  const after = applyDelta(before, delta);
  // Re-derive the delta from the floored rating so `before + delta === after` always
  // holds in ratingHistory, even when MIN_RATING clamped the result.
  const applied = after - before;
  const scored = { ...record, rating: applyDelta(player.rating, applied) };

  if (pool === "human") {
    await ctx.db.patch("players", player._id, { ...scored, ratingHuman: after });
  } else {
    await ctx.db.patch("players", player._id, { ...scored, ratingAi: after });
  }

  await ctx.db.insert("ratingHistory", {
    playerId: player._id,
    gameId,
    pool,
    before,
    after,
    delta: applied,
    createdAt: now,
  });
}
