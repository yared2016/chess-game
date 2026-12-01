import { describe, expect, test } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { as, makeTest, signUp } from "./harness.setup";
import { finalizeGame } from "../lib/games";
import { DEFAULT_FEN, PRO_ETB_PRICE, QUEUE_MAX_WAIT_MS } from "../lib/constants";
import { CHALLENGE_TIMEOUT_MS } from "../challenges";
import { buildTransactionsCsv, sanitizeCsvCell } from "../../src/lib/export-csv";

describe("Financial Balance Sync, Draw Rules, Fair Play & CSV Security", () => {
  async function seedWallet(
    t: ReturnType<typeof makeTest>,
    playerId: Id<"players">,
    availableEtb: number,
    lockedEtb = 0,
  ) {
    await t.run(async (ctx) => {
      const existing = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", playerId))
        .unique();
      const now = Date.now();
      const availSantims = Math.round(availableEtb * 100);
      const lockedSantims = Math.round(lockedEtb * 100);
      if (existing) {
        await ctx.db.patch(existing._id, {
          availableBalance: availableEtb,
          availableSantims: availSantims,
          lockedBalance: lockedEtb,
          lockedSantims,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("wallets", {
          userId: playerId,
          availableBalance: availableEtb,
          availableSantims: availSantims,
          lockedBalance: lockedEtb,
          lockedSantims,
          totalDeposited: availableEtb + lockedEtb,
          totalWithdrawn: 0,
          totalWon: 0,
          totalLost: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
    });
  }

  async function seedOnlineStakedGame(
    t: ReturnType<typeof makeTest>,
    whiteId: Id<"players">,
    blackId: Id<"players">,
    stakeEtb: number,
  ) {
    return await t.run(async (ctx) => {
      return await ctx.db.insert("games", {
        whiteId,
        blackId,
        mode: "online",
        fen: DEFAULT_FEN,
        moves: ["e4", "e5"],
        pgn: "1. e4 e5",
        turn: "w",
        status: "active",
        rated: true,
        undoCount: 0,
        hintsUsed: 0,
        stake: stakeEtb,
        escrowSettled: false,
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
      });
    });
  }

  test("1. Approved mutual draw returns 95% each + 10% of one stake commission; ordinary draw returns 100% each + 0% fee", async () => {
    const t = makeTest();
    const randomFirstPlayer = await signUp(t, "random_early_user");
    await seedWallet(t, randomFirstPlayer.id, 0, 0);

    const owner = await signUp(t, "platform_owner");
    await seedWallet(t, owner.id, 0, 0);

    const alice = await signUp(t, "alice_draw");
    const bob = await signUp(t, "bob_draw");
    await seedWallet(t, alice.id, 0, 100);
    await seedWallet(t, bob.id, 0, 100);

    const prevOwnerClerk = process.env.OWNER_CLERK_ID;
    process.env.OWNER_CLERK_ID = owner.identity.subject;
    try {
      // A. Approved Mutual Draw (100 + 100 ETB -> 95 each, 10 ETB platform commission)
      const mutualGameId = await seedOnlineStakedGame(t, alice.id, bob.id, 100);
      await t.run(async (ctx) => {
        const game = await ctx.db.get("games", mutualGameId);
        await finalizeGame(ctx, game!, {
          status: "draw",
          winner: "draw",
          endReason: "agreement",
        });
      });

      const walletsAfterMutual = await t.run(async (ctx) => {
        const wA = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", alice.id))
          .unique();
        const wB = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", bob.id))
          .unique();
        const wOwner = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", owner.id))
          .unique();
        const wRandom = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", randomFirstPlayer.id))
          .unique();
        return { wA, wB, wOwner, wRandom };
      });

      expect(walletsAfterMutual.wA?.availableBalance).toBe(95);
      expect(walletsAfterMutual.wA?.availableSantims).toBe(9500);
      expect(walletsAfterMutual.wA?.lockedSantims).toBe(0);

      expect(walletsAfterMutual.wB?.availableBalance).toBe(95);
      expect(walletsAfterMutual.wB?.availableSantims).toBe(9500);
      expect(walletsAfterMutual.wB?.lockedSantims).toBe(0);

      expect(walletsAfterMutual.wOwner?.availableBalance).toBe(10);
      expect(walletsAfterMutual.wOwner?.availableSantims).toBe(1000);
      // Random early player MUST never receive commission
      expect(walletsAfterMutual.wRandom?.availableBalance).toBe(0);
      expect(walletsAfterMutual.wRandom?.availableSantims).toBe(0);

      // B. Ordinary Chess-Rule Draw (stalemate: 100 + 100 ETB -> 100 each, 0 commission)
      await seedWallet(t, alice.id, 0, 100);
      await seedWallet(t, bob.id, 0, 100);
      const stalemateGameId = await seedOnlineStakedGame(t, alice.id, bob.id, 100);
      await t.run(async (ctx) => {
        const game = await ctx.db.get("games", stalemateGameId);
        await finalizeGame(ctx, game!, {
          status: "stalemate",
          winner: "draw",
          endReason: "stalemate",
        });
      });

      const walletsAfterStalemate = await t.run(async (ctx) => {
        const wA = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", alice.id))
          .unique();
        const wB = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", bob.id))
          .unique();
        const wOwner = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", owner.id))
          .unique();
        return { wA, wB, wOwner };
      });

      expect(walletsAfterStalemate.wA?.availableBalance).toBe(100);
      expect(walletsAfterStalemate.wA?.availableSantims).toBe(10000);
      expect(walletsAfterStalemate.wB?.availableBalance).toBe(100);
      expect(walletsAfterStalemate.wB?.availableSantims).toBe(10000);
      // Owner commission remains unchanged (still 10 ETB from mutual draw only)
      expect(walletsAfterStalemate.wOwner?.availableSantims).toBe(1000);
    } finally {
      if (prevOwnerClerk === undefined) delete process.env.OWNER_CLERK_ID;
      else process.env.OWNER_CLERK_ID = prevOwnerClerk;
    }
  });

  test("2. Decisive match win pays 90% pot to winner and 10% commission strictly to owner (never random first user)", async () => {
    const t = makeTest();
    const firstUser = await signUp(t, "unprivileged_user_01");
    await seedWallet(t, firstUser.id, 0, 0);

    const winner = await signUp(t, "winner_user");
    const loser = await signUp(t, "loser_user");
    await seedWallet(t, winner.id, 0, 100);
    await seedWallet(t, loser.id, 0, 100);

    // Explicitly clear OWNER_CLERK_ID / ADMIN_CLERK_ID to verify no fallback credit happens
    const prevOwner = process.env.OWNER_CLERK_ID;
    const prevAdmin = process.env.ADMIN_CLERK_ID;
    delete process.env.OWNER_CLERK_ID;
    delete process.env.ADMIN_CLERK_ID;
    try {
      const gameId = await seedOnlineStakedGame(t, winner.id, loser.id, 100);
      await t.run(async (ctx) => {
        const game = await ctx.db.get("games", gameId);
        await finalizeGame(ctx, game!, {
          status: "checkmate",
          winner: "w",
          endReason: "checkmate",
        });
      });

      const state = await t.run(async (ctx) => {
        const wWinner = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", winner.id))
          .unique();
        const wFirst = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", firstUser.id))
          .unique();
        const comm = await ctx.db.query("commissions").collect();
        return { wWinner, wFirst, comm };
      });

      expect(state.wWinner?.availableSantims).toBe(18000);
      expect(state.wWinner?.availableBalance).toBe(180);
      expect(state.wFirst?.availableSantims).toBe(0);
      expect(state.comm[0]?.amount).toBe(20);
    } finally {
      if (prevOwner !== undefined) process.env.OWNER_CLERK_ID = prevOwner;
      if (prevAdmin !== undefined) process.env.ADMIN_CLERK_ID = prevAdmin;
    }
  });

  test("3. Queue expiration and stale challenge cron sync both availableSantims and lockedSantims with match_unlock ledger", async () => {
    const t = makeTest();
    const queuedPlayer = await signUp(t, "queued_player");
    const challenger = await signUp(t, "challenger_player");
    const target = await signUp(t, "target_player");

    await seedWallet(t, queuedPlayer.id, 0, 50);
    await seedWallet(t, challenger.id, 20, 80);

    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.insert("queue", {
        playerId: queuedPlayer.id,
        rating: 1200,
        joinedAt: now - QUEUE_MAX_WAIT_MS - 5000,
        stake: 50,
        timeControlKey: "3+0",
      });
      await ctx.db.insert("challenges", {
        fromId: challenger.id,
        toId: target.id,
        stake: 80,
        status: "pending",
        createdAt: now - CHALLENGE_TIMEOUT_MS - 5000,
      });
    });

    await t.mutation(internal.queue.pair, {});
    const expireRes = await t.mutation(internal.challenges.expireStale, {});
    expect(expireRes.expiredCount).toBe(1);

    const wallets = await t.run(async (ctx) => {
      const qWallet = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", queuedPlayer.id))
        .unique();
      const cWallet = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", challenger.id))
        .unique();
      const ledgerQ = await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", queuedPlayer.id))
        .collect();
      const ledgerC = await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", challenger.id))
        .collect();
      return { qWallet, cWallet, ledgerQ, ledgerC };
    });

    expect(wallets.qWallet?.availableSantims).toBe(5000);
    expect(wallets.qWallet?.availableBalance).toBe(50);
    expect(wallets.qWallet?.lockedSantims).toBe(0);
    expect(wallets.qWallet?.lockedBalance).toBe(0);
    expect(wallets.ledgerQ.some((l) => l.entryType === "match_unlock")).toBe(true);

    expect(wallets.cWallet?.availableSantims).toBe(10000);
    expect(wallets.cWallet?.availableBalance).toBe(100);
    expect(wallets.cWallet?.lockedSantims).toBe(0);
    expect(wallets.ledgerC.some((l) => l.entryType === "match_unlock")).toBe(true);
  });

  test("4. Fair Play refund credits exact ETB (not 100x santims) and blocks duplicate refunds; buyProWithEtb syncs santims", async () => {
    const t = makeTest();
    const admin = await signUp(t, "fp_admin");
    await t.run(async (ctx) => {
      await ctx.db.patch(admin.id, { adminRole: "owner" });
    });

    const cheater = await signUp(t, "cheater_fp");
    const victim = await signUp(t, "victim_fp");
    await seedWallet(t, victim.id, 100, 0);

    const gameId = await seedOnlineStakedGame(t, cheater.id, victim.id, 100);
    const prevOwnerEmail = process.env.OWNER_EMAIL;
    process.env.OWNER_EMAIL = "fp_admin@example.com";
    await t.run(async (ctx) => {
      await ctx.db.patch(admin.id, { email: "fp_admin@example.com" });
    });

    try {
      const adminAuth = {
        ...admin,
        identity: { ...admin.identity, email: "fp_admin@example.com" },
      };

      const refundRes = await as(t, adminAuth).mutation(api.fairPlay.takeFairPlayAction, {
        action: "refund",
        targetPlayerId: cheater.id,
        gameId,
        adminNotes: "Confirmed engine assistance",
      });
      expect(refundRes.success).toBe(true);

      // Duplicate refund rejected
      await expect(
        as(t, adminAuth).mutation(api.fairPlay.takeFairPlayAction, {
          action: "refund",
          targetPlayerId: cheater.id,
          gameId,
        }),
      ).rejects.toThrow("fairplay-already-refunded");

      const victimState = await t.run(async (ctx) => {
        const w = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", victim.id))
          .unique();
        const logs = await ctx.db.query("financialAuditLogs").collect();
        return { w, logs };
      });

      // Exact +100 ETB (total 200 ETB = 20,000 santims), NOT 10,100 ETB
      expect(victimState.w?.availableBalance).toBe(200);
      expect(victimState.w?.availableSantims).toBe(20000);
      expect(victimState.logs.some((l) => l.amountSantims === 10000)).toBe(true);
    } finally {
      if (prevOwnerEmail === undefined) delete process.env.OWNER_EMAIL;
      else process.env.OWNER_EMAIL = prevOwnerEmail;
    }

    // buyProWithEtb syncs availableSantims and ledger
    const proBuyer = await signUp(t, "pro_buyer");
    await seedWallet(t, proBuyer.id, PRO_ETB_PRICE + 50, 0);
    const proRes = await as(t, proBuyer).mutation(api.wallets.buyProWithEtb, {});
    expect(proRes.proUntil).toBeGreaterThan(Date.now());

    const buyerWallet = await t.run(async (ctx) => {
      return await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", proBuyer.id))
        .unique();
    });
    expect(buyerWallet?.availableBalance).toBe(50);
    expect(buyerWallet?.availableSantims).toBe(5000);
  });

  test("5. CSV exporter sanitizes formula injection payloads", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("  +1+1")).toBe(`"'  +1+1"`);
    expect(sanitizeCsvCell("-100")).toBe(`"'-100"`);
    expect(sanitizeCsvCell("@SUM(A1:A2)")).toBe(`"'@SUM(A1:A2)"`);
    expect(sanitizeCsvCell('Quote "test"')).toBe(`"Quote ""test"""`);

    const csv = buildTransactionsCsv([
      {
        timestamp: 1700000000000,
        type: "=HYPERLINK(\"http://evil\")",
        amountEtb: 100,
        feeEtb: 1,
        netEtb: 99,
        status: "+pending",
        method: "telebirr",
        reference: "-REF1",
        description: "@payload",
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`"'+pending"`);
    expect(csv).toContain(`"'-REF1"`);
    expect(csv).toContain(`"'@payload"`);
  });
});
