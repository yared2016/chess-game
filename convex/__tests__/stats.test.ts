import { describe, expect, test } from "vitest";
import { api, internal } from "../_generated/api";
import { classifyGameCategory } from "../lib/gameStats";
import { as, makeTest, seedGame, signUp } from "./harness.setup";

describe("stats.landing", () => {
  test("counts online games in progress, separated categories, and total played", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");

    // 2 active free online games
    await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });
    await seedGame(t, { mode: "online", whiteId: bob.id, blackId: alice.id });
    // 1 vs-AI game (in progress)
    await seedGame(t, { mode: "ai", whiteId: alice.id, difficulty: "beginner", aiColor: "b" });
    // 1 finished free online game
    const freeFinished = await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });
    // 1 real-money online game with stake & settled escrow
    const realMoney = await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });
    // 1 local pass-and-play game
    await seedGame(t, { mode: "local", whiteId: alice.id });
    // 1 waiting lobby (must NOT be counted as played)
    const waitingLobby = await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });
    // 1 aborted/unpaid game (must NOT be counted)
    const aborted = await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });
    // 1 test game (must NOT be counted)
    const testGame = await seedGame(t, { mode: "online", whiteId: alice.id, blackId: bob.id });

    await t.run(async (ctx) => {
      await ctx.db.patch("games", freeFinished, { status: "checkmate", winner: "w" });
      await ctx.db.patch("games", realMoney, {
        status: "resigned",
        winner: "b",
        stake: 100,
        escrowTotal: 200,
        escrowSettled: true,
      });
      await ctx.db.patch("games", waitingLobby, { status: "waiting" });
      await ctx.db.patch("games", aborted, { status: "aborted" });
      await ctx.db.patch("games", testGame, { isTest: true });
    });

    // Public: no identity is set on `t` here, and the query still answers.
    const stats = await t.query(api.stats.landing, {});
    expect(stats).toEqual({
      playingNow: 2,
      gamesPlayed: 6,
      realMoneyGames: 1,
      freeGames: 3,
      aiGames: 1,
      localGames: 1,
      unclassifiedGames: 0,
      isCapped: false,
    });
  });

  test("gives AI priority over ambiguous fields and excludes unpaid/failed/one-seat records", () => {
    expect(
      classifyGameCategory({
        mode: "online",
        status: "checkmate",
        whiteId: "p1",
        blackId: null,
        aiColor: "b",
      }),
    ).toBe("ai");

    expect(
      classifyGameCategory({
        mode: "online",
        status: "active",
        whiteId: "p1",
        blackId: "p2",
        stake: 100,
        escrowTotal: 0,
        escrowSettled: false,
      }),
    ).toBe("excluded");

    expect(
      classifyGameCategory({
        mode: "online",
        status: "checkmate",
        whiteId: "p1",
        blackId: null,
      }),
    ).toBe("excluded");

    expect(
      classifyGameCategory({
        mode: "local",
        status: "checkmate",
        stake: 50,
      }),
    ).toBe("unclassified");
  });

  test("maintains O(1) siteStats counter when games are created and rebuilt", async () => {
    const t = makeTest();
    const alice = await signUp(t, "stat_alice");
    const bob = await signUp(t, "stat_bob");

    await as(t, alice).mutation(api.games.createAiGame, { difficulty: "casual" });
    await as(t, bob).mutation(api.games.createLocalGame, {});
    const alice2 = await signUp(t, "stat_charlie");
    await seedGame(t, { mode: "online", whiteId: alice2.id, blackId: bob.id });

    // Reseed authoritative aggregate from DB (picks up directly inserted row cleanly too)
    const rebuilt = await t.mutation(internal.stats.rebuildLandingStats, {});
    expect(rebuilt).toEqual({
      realMoneyGames: 0,
      freeGames: 1,
      aiGames: 1,
      localGames: 1,
      unclassifiedGames: 0,
      excludedGames: 0,
      gamesPlayed: 3,
      truncated: false,
    });

    const stats = await t.query(api.stats.landing, {});
    expect(stats.aiGames).toBe(1);
    expect(stats.freeGames).toBe(1);
    expect(stats.localGames).toBe(1);
    expect(stats.realMoneyGames).toBe(0);
    expect(stats.gamesPlayed).toBe(3);
  });

  test("is zero on an empty deployment", async () => {
    const t = makeTest();
    expect(await t.query(api.stats.landing, {})).toEqual({
      playingNow: 0,
      gamesPlayed: 0,
      realMoneyGames: 0,
      freeGames: 0,
      aiGames: 0,
      localGames: 0,
      unclassifiedGames: 0,
      isCapped: false,
    });
  });
});
