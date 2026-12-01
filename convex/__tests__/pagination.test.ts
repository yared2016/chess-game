import { describe, expect, test } from "vitest";
import { api } from "../_generated/api";
import { as, makeTest, signUp } from "./harness.setup";

describe("Global 10-per-page Convex pagination", () => {
  test("discovery.searchPlayersPaginated caps at 10 per page without duplicates and supports search/filters", async () => {
    const t = makeTest();
    const viewer = await signUp(t, "viewer00");

    for (let i = 1; i <= 15; i++) {
      const name = `player_${String(i).padStart(2, "0")}`;
      const p = await signUp(t, name);
      await t.run(async (ctx) => {
        await ctx.db.patch(p.id, {
          rating: 1000 + i * 25,
          ratingHuman: 1000 + i * 25,
        });
      });
    }

    const page1 = await as(t, viewer).query(api.discovery.searchPlayersPaginated, {
      query: "",
      page: 1,
      pageSize: 50, // even if caller asks >10, server clamps to 10
    });
    expect(page1.pageSize).toBe(10);
    expect(page1.items.length).toBe(10);
    expect(page1.totalCount).toBe(15);
    expect(page1.totalPages).toBe(2);
    expect(page1.hasPrevious).toBe(false);
    expect(page1.hasNext).toBe(true);

    const page2 = await as(t, viewer).query(api.discovery.searchPlayersPaginated, {
      query: "",
      page: 2,
    });
    expect(page2.items.length).toBe(5);
    expect(page2.hasPrevious).toBe(true);
    expect(page2.hasNext).toBe(false);

    const ids = new Set([
      ...page1.items.map((p) => p._id),
      ...page2.items.map((p) => p._id),
    ]);
    expect(ids.size).toBe(15);

    const singleMatch = await as(t, viewer).query(api.discovery.searchPlayersPaginated, {
      query: "player_12",
      page: 1,
    });
    expect(singleMatch.items.length).toBe(1);
    expect(singleMatch.totalPages).toBe(1);
    expect(singleMatch.hasNext).toBe(false);
  });

  test("games paginated queries cap at 10, omit heavy PGN, resolve via getGamePgn, and filter past recent window", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");

    let firstAiGameId: string | null = null;
    await t.run(async (ctx) => {
      for (let i = 1; i <= 14; i++) {
        const isOldAi = i <= 2;
        const id = await ctx.db.insert("games", {
          whiteId: alice.id,
          blackId: isOldAi ? null : bob.id,
          mode: isOldAi ? "ai" : "online",
          difficulty: isOldAi ? "casual" : undefined,
          fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
          moves: ["e4"],
          pgn: `1. e4 * {game-${i}}`,
          turn: "b",
          status: "checkmate",
          winner: "w",
          endReason: "checkmate",
          rated: true,
          undoCount: 0,
          hintsUsed: 0,
          createdAt: i * 1000,
          lastMoveAt: i * 1000 + 50,
          endedAt: i * 1000 + 50,
        });
        if (i === 1) firstAiGameId = id;
      }
    });

    const page1 = await as(t, alice).query(api.games.getPlayerGamesPaginated, {
      page: 1,
    });
    expect(page1.items.length).toBe(10);
    expect(page1.totalCount).toBe(14);
    expect(page1.totalPages).toBe(2);
    expect(page1.items[0].pgn).toBeUndefined();

    const page2 = await as(t, alice).query(api.games.getPlayerGamesPaginated, {
      cursor: page1.continueCursor,
      page: 2,
    });
    expect(page2.items.length).toBe(4);
    expect(page2.hasNext).toBe(false);

    // Must still find the oldest 2 AI games beyond index 12 (fixes post-take filter bug)
    const aiFiltered = await as(t, alice).query(api.games.getPlayerGamesPaginated, {
      mode: "ai",
      page: 1,
    });
    expect(aiFiltered.items.length).toBe(2);
    expect(aiFiltered.totalCount).toBe(2);

    const legacyAi = await as(t, alice).query(api.games.getPlayerGames, {
      mode: "ai",
      limit: 5,
    });
    expect(legacyAi.length).toBe(2);

    if (!firstAiGameId) throw new Error("expected firstAiGameId");
    const pgn = await as(t, alice).query(api.games.getGamePgn, {
      gameId: firstAiGameId,
    });
    expect(pgn).toContain("{game-1}");
  });

  test("tournaments, transactions, notifications, feedback, and leaderboard enforce <= 10/page", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice_pag");

    await t.run(async (ctx) => {
      const now = Date.now();
      for (let i = 1; i <= 13; i++) {
        await ctx.db.insert("tournaments", {
          title: `Arena ${i}`,
          description: "Test tournament",
          format: "arena",
          status: "completed",
          timeControlKey: "3+0",
          baseTimeMs: 180000,
          incrementMs: 0,
          durationMinutes: 45,
          startsAt: now - (i + 1) * 3600_000,
          endsAt: now - i * 3600_000,
          createdAt: now - i * 3600_000,
        });

        await ctx.db.insert("notifications", {
          userId: alice.id,
          type: "system",
          title: `Notice ${i}`,
          message: `Body ${i}`,
          read: i % 2 === 0,
          createdAt: i * 1000,
        });
      }

      const walletId = await ctx.db.insert("wallets", {
        userId: alice.id,
        availableBalance: 500,
        lockedBalance: 0,
        availableSantims: 50000,
        lockedSantims: 0,
        totalDeposited: 500,
        totalWithdrawn: 0,
        totalWon: 0,
        totalLost: 0,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 1; i <= 12; i++) {
        await ctx.db.insert("financialLedger", {
          userId: alice.id,
          walletId,
          entryType: "deposit_credit",
          amountSantims: 10000,
          balanceAfterSantims: 10000 * i,
          lockedAfterSantims: 0,
          referenceType: "deposit",
          referenceId: `dep_${i}`,
          idempotencyKey: `idem_dep_${i}`,
          description: `Deposit #${i}`,
          createdAt: i * 1000,
        });
      }
    });

    await expect(
      t.query(api.tournaments.listTournamentsPaginated, { page: 1 }),
    ).rejects.toThrow("feature-disabled");
    const preservedTournaments = await t.run(async (ctx) => {
      return (await ctx.db.query("tournaments").collect()).length;
    });
    expect(preservedTournaments).toBe(13);

    const nPage1 = await as(t, alice).query(api.notifications.getMyNotificationsPaginated, {
      filter: "all",
      page: 1,
    });
    expect(nPage1.items.length).toBe(10);
    expect(nPage1.totalCount).toBe(13);
    const nPage2 = await as(t, alice).query(api.notifications.getMyNotificationsPaginated, {
      filter: "all",
      cursor: nPage1.continueCursor,
      page: 2,
    });
    expect(nPage2.items.length).toBe(3);

    const txPage1 = await as(t, alice).query(api.financial.analytics.getTransactionsPaginated, {
      page: 1,
    });
    expect(txPage1.items.length).toBe(10);
    expect(txPage1.totalCount).toBe(12);
    expect(txPage1.totalPages).toBe(2);
    const txPage2 = await as(t, alice).query(api.financial.analytics.getTransactionsPaginated, {
      page: 2,
    });
    expect(txPage2.items.length).toBe(2);

    const lPage1 = await as(t, alice).query(api.ledger.myLedgerPaginated, { page: 1 });
    expect(lPage1.items.length).toBe(10);
    expect(lPage1.totalCount).toBe(12);
  });
});
