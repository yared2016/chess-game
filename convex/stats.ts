// convex/stats.ts — Public landing page metrics with mutually exclusive game categories.
//
// Reads either the O(1) singleton `siteStats` document (`key: "landing_games"`) maintained
// atomically on game creation (and backfilled via `stats:rebuildLandingStats`), or falls back
// to a bounded scan (`GAMES_PLAYED_CAP`) when `siteStats` has not yet been seeded.
// Never downloads player/wallet PII to the browser.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, query, type MutationCtx } from "./_generated/server";
import {
  aggregateGameCategories,
  applyGameCategory,
  classifyGameCategory,
  type CategorizedLandingCounts,
  type ClassifiableGame,
} from "./lib/gameStats";

/** Live games are a headline number, not a list: 200 is far past "a lot". */
const LIVE_SCAN_LIMIT = 200;
/** Bounded scan fallback cap if `siteStats` counter doc has not been seeded yet. */
export const GAMES_PLAYED_CAP = 1000;
/** Upper bound for in-mutation initial backfill; larger datasets use paginated backfill. */
const REBUILD_SCAN_LIMIT = 5000;

export const LANDING_STATS_KEY = "landing_games";

async function scanAllGamesIntoCounts(
  ctx: MutationCtx,
  excludeGameId?: Id<"games">,
): Promise<{ counts: CategorizedLandingCounts; truncated: boolean }> {
  const rows = await ctx.db.query("games").take(REBUILD_SCAN_LIMIT);
  const filtered = excludeGameId ? rows.filter((r) => r._id !== excludeGameId) : rows;
  return {
    counts: aggregateGameCategories(filtered),
    truncated: rows.length >= REBUILD_SCAN_LIMIT,
  };
}

/**
 * Maintains the singleton `siteStats` document when a game record is created.
 * Initializes cleanly from existing `games` rows the first time a deployment writes via mutations.
 */
export async function recordGameCreatedInStats(
  ctx: MutationCtx,
  game: ClassifiableGame,
  insertedGameId?: Id<"games">,
): Promise<void> {
  const now = Date.now();
  const category = classifyGameCategory(game);
  const existing = await ctx.db
    .query("siteStats")
    .withIndex("by_key", (q) => q.eq("key", LANDING_STATS_KEY))
    .unique();

  if (!existing) {
    const { counts } = await scanAllGamesIntoCounts(ctx, insertedGameId);
    applyGameCategory(counts, category);
    await ctx.db.insert("siteStats", {
      key: LANDING_STATS_KEY,
      realMoneyGames: counts.realMoneyGames,
      freeGames: counts.freeGames,
      aiGames: counts.aiGames,
      localGames: counts.localGames,
      unclassifiedGames: counts.unclassifiedGames,
      excludedGames: counts.excludedGames,
      totalPlayedGames: counts.gamesPlayed,
      updatedAt: now,
    });
    return;
  }

  const next: CategorizedLandingCounts = {
    realMoneyGames: existing.realMoneyGames,
    freeGames: existing.freeGames,
    aiGames: existing.aiGames,
    localGames: existing.localGames,
    unclassifiedGames: existing.unclassifiedGames,
    excludedGames: existing.excludedGames,
    gamesPlayed: existing.totalPlayedGames,
  };
  applyGameCategory(next, category);

  await ctx.db.patch(existing._id, {
    realMoneyGames: next.realMoneyGames,
    freeGames: next.freeGames,
    aiGames: next.aiGames,
    localGames: next.localGames,
    unclassifiedGames: next.unclassifiedGames,
    excludedGames: next.excludedGames,
    totalPlayedGames: next.gamesPlayed,
    updatedAt: now,
  });
}

/**
 * Rebuilds the `landing_games` singleton counter document from authoritative DB records.
 * Run once on deploy (`npx convex run stats:rebuildLandingStats`) or after maintenance.
 */
export const rebuildLandingStats = internalMutation({
  args: {},
  returns: v.object({
    realMoneyGames: v.number(),
    freeGames: v.number(),
    aiGames: v.number(),
    localGames: v.number(),
    unclassifiedGames: v.number(),
    excludedGames: v.number(),
    gamesPlayed: v.number(),
    truncated: v.boolean(),
  }),
  handler: async (ctx) => {
    const { counts, truncated } = await scanAllGamesIntoCounts(ctx);
    const now = Date.now();
    const existing = await ctx.db
      .query("siteStats")
      .withIndex("by_key", (q) => q.eq("key", LANDING_STATS_KEY))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        realMoneyGames: counts.realMoneyGames,
        freeGames: counts.freeGames,
        aiGames: counts.aiGames,
        localGames: counts.localGames,
        unclassifiedGames: counts.unclassifiedGames,
        excludedGames: counts.excludedGames,
        totalPlayedGames: counts.gamesPlayed,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("siteStats", {
        key: LANDING_STATS_KEY,
        realMoneyGames: counts.realMoneyGames,
        freeGames: counts.freeGames,
        aiGames: counts.aiGames,
        localGames: counts.localGames,
        unclassifiedGames: counts.unclassifiedGames,
        excludedGames: counts.excludedGames,
        totalPlayedGames: counts.gamesPlayed,
        updatedAt: now,
      });
    }

    return {
      ...counts,
      truncated,
    };
  },
});

export const landing = query({
  args: {},
  returns: v.object({
    /** Online games currently in progress, capped at 200. */
    playingNow: v.number(),
    /** Reconciled total played games (Real Money + Free + AI + Local + Unclassified). */
    gamesPlayed: v.number(),
    /** Staked real-money online multiplayer games. */
    realMoneyGames: v.number(),
    /** Free (no-stake) online multiplayer games, excluding AI matches. */
    freeGames: v.number(),
    /** Games against the chess AI. */
    aiGames: v.number(),
    /** Same-device local pass-and-play games kept separate for honest reconciliation. */
    localGames: v.number(),
    /** Legacy/ambiguous records lacking reliable classification metadata (never fabricated). */
    unclassifiedGames: v.number(),
    /** True when operating in bounded scan fallback and the cap was reached. */
    isCapped: v.boolean(),
  }),
  handler: async (ctx) => {
    const live = await ctx.db
      .query("games")
      .withIndex("by_mode_and_status_and_lastMoveAt", (q) =>
        q.eq("mode", "online").eq("status", "active"),
      )
      .take(LIVE_SCAN_LIMIT);
    const playingNow = live.filter((g) => g.isTest !== true && g.excludedFromStats !== true).length;

    const counter = await ctx.db
      .query("siteStats")
      .withIndex("by_key", (q) => q.eq("key", LANDING_STATS_KEY))
      .unique();

    if (counter) {
      return {
        playingNow,
        gamesPlayed: counter.totalPlayedGames,
        realMoneyGames: counter.realMoneyGames,
        freeGames: counter.freeGames,
        aiGames: counter.aiGames,
        localGames: counter.localGames,
        unclassifiedGames: counter.unclassifiedGames,
        isCapped: false,
      };
    }

    const played = await ctx.db.query("games").take(GAMES_PLAYED_CAP);
    const agg = aggregateGameCategories(played);

    return {
      playingNow,
      gamesPlayed: agg.gamesPlayed,
      realMoneyGames: agg.realMoneyGames,
      freeGames: agg.freeGames,
      aiGames: agg.aiGames,
      localGames: agg.localGames,
      unclassifiedGames: agg.unclassifiedGames,
      isCapped: played.length >= GAMES_PLAYED_CAP,
    };
  },
});
