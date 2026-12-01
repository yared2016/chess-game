// convex/wallets.ts
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { optionalPlayer, requirePlayer, resolvePlatformCommissionPlayer } from "./lib/auth";
import { COMMISSION_RATE, PRO_ETB_PRICE } from "./lib/constants";
import { postLedgerEntry } from "./ledger";

export const getOrCreate = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return null;
    return await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .first();
  },
});

export const ensureWallet = mutation({
  args: {},
  handler: async (ctx) => {
    const player = await requirePlayer(ctx);
    const existing = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .first();

    if (existing !== null) return existing._id;

    const now = Date.now();
    return await ctx.db.insert("wallets", {
      userId: player._id,
      availableBalance: 0,
      lockedBalance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      totalWon: 0,
      totalLost: 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const getBalance = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) {
      return { available: 0, locked: 0, total: 0 };
    }
    const wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .first();

    if (wallet === null) {
      return { available: 0, locked: 0, total: 0 };
    }

    return {
      available: wallet.availableBalance,
      locked: wallet.lockedBalance,
      total: wallet.availableBalance + wallet.lockedBalance,
    };
  },
});

export const lockForMatch = internalMutation({
  args: {
    playerId: v.id("players"),
    amount: v.number(),
  },
  handler: async (ctx, args) => {
    const wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", args.playerId))
      .unique();

    if (wallet === null) throw new Error("wallet-not-found");
    if (wallet.status === "frozen") throw new Error("wallet-is-frozen");
    const stakeSantims = Math.round(args.amount * 100);
    const avail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const locked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);
    if (avail < stakeSantims) throw new Error("insufficient-funds");

    const newAvail = avail - stakeSantims;
    const newLocked = locked + stakeSantims;
    await ctx.db.patch(wallet._id, {
      availableSantims: newAvail,
      availableBalance: newAvail / 100,
      lockedSantims: newLocked,
      lockedBalance: newLocked / 100,
      updatedAt: Date.now(),
    });
  },
});

export const releaseToWinner = internalMutation({
  args: {
    winnerId: v.id("players"),
    loserId: v.id("players"),
    stake: v.number(),
    gameId: v.id("games"),
  },
  handler: async (ctx, args) => {
    const winnerWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", args.winnerId))
      .unique();
    const loserWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", args.loserId))
      .unique();

    if (!winnerWallet || !loserWallet) throw new Error("wallet-not-found");

    const now = Date.now();
    const stakeSantims = Math.round(args.stake * 100);
    const totalPoolSantims = stakeSantims * 2;
    const commissionSantims = Math.round(totalPoolSantims * COMMISSION_RATE);
    const payoutSantims = totalPoolSantims - commissionSantims;

    const wAvail = winnerWallet.availableSantims ?? Math.round(winnerWallet.availableBalance * 100);
    const wLocked = winnerWallet.lockedSantims ?? Math.round(winnerWallet.lockedBalance * 100);
    const newWAvail = wAvail + payoutSantims;
    const newWLocked = Math.max(0, wLocked - stakeSantims);

    await ctx.db.patch(winnerWallet._id, {
      lockedSantims: newWLocked,
      lockedBalance: newWLocked / 100,
      availableSantims: newWAvail,
      availableBalance: newWAvail / 100,
      totalWon: winnerWallet.totalWon + payoutSantims / 100,
      updatedAt: now,
    });

    const lLocked = loserWallet.lockedSantims ?? Math.round(loserWallet.lockedBalance * 100);
    const newLLocked = Math.max(0, lLocked - stakeSantims);
    await ctx.db.patch(loserWallet._id, {
      lockedSantims: newLLocked,
      lockedBalance: newLLocked / 100,
      totalLost: loserWallet.totalLost + stakeSantims / 100,
      updatedAt: now,
    });

    await ctx.db.insert("commissions", {
      gameId: args.gameId,
      amount: commissionSantims / 100,
      transferred: false,
      createdAt: now,
    });

    // Credit commission strictly to platform owner/admin wallet
    if (commissionSantims > 0) {
      const adminPlayer = await resolvePlatformCommissionPlayer(ctx);
      if (adminPlayer) {
        let adminWallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", adminPlayer._id))
          .unique();

        if (!adminWallet) {
          const id = await ctx.db.insert("wallets", {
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
          adminWallet = await ctx.db.get(id);
        }
        if (adminWallet) {
          const aAvail = adminWallet.availableSantims ?? Math.round(adminWallet.availableBalance * 100);
          const aLocked = adminWallet.lockedSantims ?? Math.round(adminWallet.lockedBalance * 100);
          const newAAvail = aAvail + commissionSantims;
          await postLedgerEntry(ctx, {
            userId: adminPlayer._id,
            walletId: adminWallet._id,
            entryType: "platform_commission",
            amountSantims: commissionSantims,
            balanceAfterSantims: newAAvail,
            lockedAfterSantims: aLocked,
            referenceType: "match",
            referenceId: String(args.gameId),
            idempotencyKey: `platform_commission_${args.gameId}`,
            description: `Match commission for game ${args.gameId} (${commissionSantims / 100} ETB)`,
            now,
          });
          await ctx.db.patch(adminWallet._id, {
            availableSantims: newAAvail,
            availableBalance: newAAvail / 100,
            totalWon: (adminWallet.totalWon ?? 0) + commissionSantims / 100,
            updatedAt: now,
          });
        }
      }
    }
  },
});

export const refundBoth = internalMutation({
  args: {
    whiteId: v.id("players"),
    blackId: v.id("players"),
    stake: v.number(),
  },
  handler: async (ctx, args) => {
    const whiteWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", args.whiteId))
      .unique();
    const blackWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", args.blackId))
      .unique();

    const now = Date.now();
    const stakeSantims = Math.round(args.stake * 100);
    for (const wallet of [whiteWallet, blackWallet]) {
      if (!wallet) continue;
      const avail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
      const locked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);
      const refund = Math.min(locked, stakeSantims);
      const newAvail = avail + refund;
      const newLocked = Math.max(0, locked - refund);
      await ctx.db.patch(wallet._id, {
        lockedSantims: newLocked,
        lockedBalance: newLocked / 100,
        availableSantims: newAvail,
        availableBalance: newAvail / 100,
        updatedAt: now,
      });
    }
  },
});

export const buyProWithEtb = mutation({
  args: {},
  handler: async (ctx) => {
    const player = await requirePlayer(ctx);
    const wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();

    if (!wallet) throw new Error("wallet-not-found");
    if (wallet.status === "frozen") throw new Error("wallet-is-frozen");
    if (wallet.stakingRestricted) throw new Error("wallet-restricted");

    const priceSantims = Math.round(PRO_ETB_PRICE * 100);
    const currentAvail = wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const currentLocked = wallet.lockedSantims ?? Math.round(wallet.lockedBalance * 100);
    if (currentAvail < priceSantims) {
      throw new Error(`Insufficient funds. Pro membership requires ${PRO_ETB_PRICE} ETB.`);
    }

    const now = Date.now();
    const newAvail = currentAvail - priceSantims;
    const currentProUntil = player.proUntil && player.proUntil > now ? player.proUntil : now;
    const newProUntil = currentProUntil + 30 * 24 * 60 * 60 * 1000;

    await postLedgerEntry(ctx, {
      userId: player._id,
      walletId: wallet._id,
      entryType: "admin_adjustment",
      amountSantims: -priceSantims,
      balanceAfterSantims: newAvail,
      lockedAfterSantims: currentLocked,
      referenceType: "system",
      referenceId: `pro_sub_${player._id}_${now}`,
      idempotencyKey: `pro_sub_${player._id}_${now}`,
      description: `Pro membership (30 days) purchased (${PRO_ETB_PRICE} ETB)`,
      now,
    });

    await ctx.db.patch(wallet._id, {
      availableSantims: newAvail,
      availableBalance: newAvail / 100,
      updatedAt: now,
    });

    await ctx.db.patch(player._id, {
      proUntil: newProUntil,
      updatedAt: now,
    });

    return { proUntil: newProUntil };
  },
});
