/**
 * Mutually exclusive homepage game classification helpers.
 *
 * Classification priority:
 * 1. Exclude test records, explicit exclusions, failed payments, waiting lobbies, and cancelled/aborted/unfunded records.
 * 2. AI Games (highest game-mode priority whenever AI metadata exists, preventing AI records from counting as Free multiplayer).
 * 3. Real Money Games (online multiplayer with both human seats + authoritative positive stake/escrow evidence).
 * 4. Free Games (online multiplayer with both human seats and zero stake/escrow).
 * 5. Local Pass-and-Play (same-device local games, kept separate for transparent total reconciliation).
 * 6. Unclassified (ambiguous historical records lacking reliable mode/opponent metadata; never fabricated).
 */

export type LandingGameCategory =
  | "real_money"
  | "free"
  | "ai"
  | "local"
  | "unclassified"
  | "excluded";

export interface ClassifiableGame {
  mode?: string | null;
  status?: string | null;
  whiteId?: unknown;
  blackId?: unknown;
  aiColor?: string | null;
  difficulty?: string | null;
  stake?: number | null;
  stakeSantims?: number | bigint | null;
  escrowTotal?: number | null;
  escrowTotalSantims?: number | bigint | null;
  escrowSettled?: boolean | null;
  escrowTransactionId?: string | null;
  isTest?: boolean | null;
  excludedFromStats?: boolean | null;
  paymentFailed?: boolean | null;
}

export interface CategorizedLandingCounts {
  realMoneyGames: number;
  freeGames: number;
  aiGames: number;
  localGames: number;
  unclassifiedGames: number;
  excludedGames: number;
  gamesPlayed: number;
}

const EXCLUDED_STATUSES = new Set([
  "waiting",
  "pending",
  "aborted",
  "cancelled",
  "canceled",
  "expired",
  "declined",
  "failed",
]);

function hasPositiveAmount(
  santims: number | bigint | null | undefined,
  etb: number | null | undefined,
): boolean {
  if (typeof santims === "bigint") {
    if (santims > BigInt(0)) return true;
  } else if (typeof santims === "number" && Number.isFinite(santims) && santims > 0) {
    return true;
  }
  return typeof etb === "number" && Number.isFinite(etb) && etb > 0;
}

function hasExplicitZeroEscrow(game: ClassifiableGame): boolean {
  const zeroSantims =
    typeof game.escrowTotalSantims === "bigint"
      ? game.escrowTotalSantims === BigInt(0)
      : game.escrowTotalSantims === 0;
  return (game.escrowTotal === 0 || zeroSantims) && !game.escrowSettled && !game.escrowTransactionId;
}

export function classifyGameCategory(game: ClassifiableGame): LandingGameCategory {
  if (game.isTest === true || game.excludedFromStats === true || game.paymentFailed === true) {
    return "excluded";
  }

  if (game.status && EXCLUDED_STATUSES.has(game.status)) {
    return "excluded";
  }

  // Rule: Give AI classification priority if AI metadata is present on historical/mixed records.
  if (game.mode === "ai" || game.aiColor != null || game.difficulty != null) {
    return "ai";
  }

  const hasStake = hasPositiveAmount(game.stakeSantims, game.stake);
  const hasEscrowAmount = hasPositiveAmount(game.escrowTotalSantims, game.escrowTotal);
  const hasBothSeats = game.whiteId != null && game.blackId != null;

  if (game.mode === "online") {
    if (!hasBothSeats) {
      return "excluded";
    }

    if (hasStake || hasEscrowAmount) {
      if (hasExplicitZeroEscrow(game)) {
        return "excluded";
      }
      if (!hasEscrowAmount && game.escrowSettled === false && !game.escrowTransactionId) {
        return "excluded";
      }
      return "real_money";
    }

    return "free";
  }

  if (game.mode === "local") {
    // Do not guess/misclassify anomalous local rows carrying money fields.
    if (hasStake || hasEscrowAmount) {
      return "unclassified";
    }
    return "local";
  }

  return "unclassified";
}

export function emptyLandingCounts(): CategorizedLandingCounts {
  return {
    realMoneyGames: 0,
    freeGames: 0,
    aiGames: 0,
    localGames: 0,
    unclassifiedGames: 0,
    excludedGames: 0,
    gamesPlayed: 0,
  };
}

export function applyGameCategory(
  counts: CategorizedLandingCounts,
  category: LandingGameCategory,
): void {
  switch (category) {
    case "real_money":
      counts.realMoneyGames += 1;
      counts.gamesPlayed += 1;
      break;
    case "free":
      counts.freeGames += 1;
      counts.gamesPlayed += 1;
      break;
    case "ai":
      counts.aiGames += 1;
      counts.gamesPlayed += 1;
      break;
    case "local":
      counts.localGames += 1;
      counts.gamesPlayed += 1;
      break;
    case "unclassified":
      counts.unclassifiedGames += 1;
      counts.gamesPlayed += 1;
      break;
    case "excluded":
      counts.excludedGames += 1;
      break;
  }
}

export function aggregateGameCategories(
  games: Iterable<ClassifiableGame>,
): CategorizedLandingCounts {
  const counts = emptyLandingCounts();
  for (const game of games) {
    applyGameCategory(counts, classifyGameCategory(game));
  }
  return counts;
}
