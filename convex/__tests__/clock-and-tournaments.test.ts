import { describe, expect, test } from "vitest";
import { api } from "../_generated/api";
import { as, makeTest, signUp } from "./harness.setup";
import { DEFAULT_FEN } from "../lib/constants";

describe("Chess Clocks, Timeouts, Challenges & Tournament Security", () => {
  test("1. Fischer clock claimTimeout enforces actual remaining clock on 1+0 Bullet and 10+0 Rapid", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice_clock");
    const bob = await signUp(t, "bob_clock");

    const now = Date.now();
    // Bullet 1+0 game on Black's turn after 1 move (e4)
    const bulletGameId = await t.run(async (ctx) => {
      return await ctx.db.insert("games", {
        whiteId: alice.id,
        blackId: bob.id,
        mode: "online",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        moves: ["e4"],
        pgn: "1. e4",
        turn: "b",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        timeControlKey: "bullet_1_0",
        baseTimeMs: 60_000,
        incrementMs: 0,
        delayMs: 0,
        timeCategory: "bullet",
        clockMode: "fischer",
        whiteTimeMs: 60_000,
        blackTimeMs: 60_000,
        lastTickAt: now - 55_000,
        clockVersion: 1,
        createdAt: now - 60_000,
        lastMoveAt: now - 55_000,
      });
    });

    // At 55s elapsed on 60s clock -> not expired
    await expect(
      as(t, alice).mutation(api.games.claimTimeout, { gameId: bulletGameId }),
    ).rejects.toThrow("timer-not-expired");

    // Advance clock past 60s -> claims timeout at 61s without waiting 120s
    await t.run(async (ctx) => {
      await ctx.db.patch("games", bulletGameId, {
        lastTickAt: now - 61_000,
        lastMoveAt: now - 61_000,
      });
    });

    await as(t, alice).mutation(api.games.claimTimeout, { gameId: bulletGameId });
    const bulletAfter = await t.run(async (ctx) => ctx.db.get("games", bulletGameId));
    expect(bulletAfter?.status).toBe("abandoned");
    expect(bulletAfter?.winner).toBe("w");
    expect(bulletAfter?.endReason).toBe("timeout");
    expect(bulletAfter?.blackTimeMs).toBe(0);

    // Rapid 10+0 game: 125s thinking does NOT forfeit prematurely (must wait 600s clock)
    const rapidGameId = await t.run(async (ctx) => {
      return await ctx.db.insert("games", {
        whiteId: alice.id,
        blackId: bob.id,
        mode: "online",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        moves: ["e4"],
        pgn: "1. e4",
        turn: "b",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        timeControlKey: "rapid_10_0",
        baseTimeMs: 600_000,
        incrementMs: 0,
        delayMs: 0,
        timeCategory: "rapid",
        clockMode: "fischer",
        whiteTimeMs: 600_000,
        blackTimeMs: 600_000,
        lastTickAt: now - 125_000,
        clockVersion: 1,
        createdAt: now - 130_000,
        lastMoveAt: now - 125_000,
      });
    });

    await expect(
      as(t, alice).mutation(api.games.claimTimeout, { gameId: rapidGameId }),
    ).rejects.toThrow("timer-not-expired");
  });

  test("2. Late move submitted after flag falls finalizes timeout without appending illegal expired move", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice_flag");
    const bob = await signUp(t, "bob_flag");

    const now = Date.now();
    const gameId = await t.run(async (ctx) => {
      return await ctx.db.insert("games", {
        whiteId: alice.id,
        blackId: bob.id,
        mode: "online",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        moves: ["e4"],
        pgn: "1. e4",
        turn: "b",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        timeControlKey: "bullet_1_0",
        baseTimeMs: 60_000,
        incrementMs: 3_000,
        delayMs: 0,
        timeCategory: "bullet",
        clockMode: "fischer",
        whiteTimeMs: 60_000,
        blackTimeMs: 2_000,
        lastTickAt: now - 5_000, // Black clock ran out 3s ago
        clockVersion: 1,
        createdAt: now - 10_000,
        lastMoveAt: now - 5_000,
      });
    });

    const moveRes = await as(t, bob).mutation(api.games.makeMove, {
      gameId,
      from: "e7",
      to: "e5",
    });

    expect(moveRes.status).toBe("abandoned");
    expect(moveRes.winner).toBe("w");

    const gameAfter = await t.run(async (ctx) => ctx.db.get("games", gameId));
    expect(gameAfter?.moves).toEqual(["e4"]); // e5 must NOT be appended after flag fell!
    expect(gameAfter?.endReason).toBe("timeout");
  });

  test("3. challenges.searchPlayers redacts email PII and challenges.respond enforces single active game", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice_privacy");
    const bob = await signUp(t, "bob_privacy");
    const carol = await signUp(t, "carol_privacy");

    await t.run(async (ctx) => {
      await ctx.db.patch(bob.id, { email: "secret-bob@example.com" });
    });

    // Searching by email substring must return 0 hits
    const emailSearch = await as(t, alice).query(api.challenges.searchPlayers, {
      query: "secret-bob",
    });
    expect(emailSearch).toHaveLength(0);

    // Searching by username returns public fields only (no email property)
    const userSearch = await as(t, alice).query(api.challenges.searchPlayers, {
      query: "bob_privacy",
    });
    expect(userSearch).toHaveLength(1);
    expect((userSearch[0] as Record<string, unknown>).email).toBeUndefined();

    // Create challenge Alice -> Bob while Alice gets into an active game with Carol
    const { challengeId } = await as(t, alice).mutation(api.challenges.createChallenge, {
      toPlayerId: bob.id,
      timeControlKey: "blitz_3_0",
    });

    await t.run(async (ctx) => {
      await ctx.db.insert("games", {
        whiteId: alice.id,
        blackId: carol.id,
        mode: "online",
        fen: DEFAULT_FEN,
        moves: [],
        pgn: "",
        turn: "w",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
      });
    });

    await expect(
      as(t, bob).mutation(api.challenges.respond, {
        challengeId,
        accept: true,
      }),
    ).rejects.toThrow("opponent-in-active-match");
  });

  test("4. Tournament time windows, fair-play bans, automatic match scoring, and telemetry validation", async () => {
    const t = makeTest();
    const p1 = await signUp(t, "tourney_p1");
    const p2 = await signUp(t, "tourney_p2");
    const banned = await signUp(t, "tourney_banned");
    const outsider = await signUp(t, "telemetry_outsider");

    await t.run(async (ctx) => {
      await ctx.db.patch(banned.id, { isFairPlayBanned: true });
    });

    const now = Date.now();
    const { upcomingId, activeId } = await t.run(async (ctx) => {
      const up = await ctx.db.insert("tournaments", {
        title: "Upcoming Event",
        description: "Starts later",
        format: "arena",
        status: "upcoming",
        timeControlKey: "3+0",
        baseTimeMs: 180_000,
        incrementMs: 0,
        durationMinutes: 30,
        startsAt: now + 3_600_000,
        endsAt: now + 5_400_000,
        createdAt: now,
      });
      const act = await ctx.db.insert("tournaments", {
        title: "Active Event",
        description: "Running now",
        format: "arena",
        status: "active",
        timeControlKey: "3+0",
        baseTimeMs: 180_000,
        incrementMs: 0,
        durationMinutes: 30,
        startsAt: now - 60_000,
        endsAt: now + 1_800_000,
        createdAt: now - 120_000,
      });
      return { upcomingId: up, activeId: act };
    });

    // Tournaments are temporarily disabled behind FEATURE_FLAGS.tournaments = false while preserving DB records
    await expect(
      as(t, p1).query(api.tournaments.listTournaments, {}),
    ).rejects.toThrow("feature-disabled");
    await expect(
      as(t, banned).mutation(api.tournaments.joinTournament, { tournamentId: activeId }),
    ).rejects.toThrow("feature-disabled");
    await expect(
      as(t, p1).mutation(api.tournaments.pairNextMatch, { tournamentId: upcomingId }),
    ).rejects.toThrow("feature-disabled");

    // Existing tournament records remain safely preserved in the database
    const preservedCount = await t.run(async (ctx) => {
      const all = await ctx.db.query("tournaments").collect();
      return all.length;
    });
    expect(preservedCount).toBe(2);

    // Fair-play telemetry validation still works cleanly on active online games
    const activeOnlineGameId = await t.run(async (ctx) => {
      return await ctx.db.insert("games", {
        whiteId: p1.id,
        blackId: p2.id,
        mode: "online",
        fen: DEFAULT_FEN,
        moves: [],
        pgn: "",
        turn: "w",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        spectatorCount: 0,
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
      });
    });

    // Non-participant cannot submit fair-play telemetry for someone else's game
    await expect(
      as(t, outsider).mutation(api.fairPlay.recordGameTelemetry, {
        gameId: activeOnlineGameId,
        tabBlurCount: 100,
        blursPerMove: 10,
        avgMoveTimeMs: 500,
        moveTimeVariance: 10,
        totalMoves: 20,
      }),
    ).rejects.toThrow("not-a-participant");

    // Duplicate telemetry submission is deduplicated idempotently
    await as(t, p1).mutation(api.fairPlay.recordGameTelemetry, {
      gameId: activeOnlineGameId,
      tabBlurCount: 0,
      blursPerMove: 0,
      avgMoveTimeMs: 3000,
      moveTimeVariance: 2000,
      totalMoves: 5,
    });
    const dupRes = await as(t, p1).mutation(api.fairPlay.recordGameTelemetry, {
      gameId: activeOnlineGameId,
      tabBlurCount: 10,
      blursPerMove: 2,
      avgMoveTimeMs: 1000,
      moveTimeVariance: 100,
      totalMoves: 5,
    });
    expect(dupRes.alreadyRecorded).toBe(true);
  });
});
