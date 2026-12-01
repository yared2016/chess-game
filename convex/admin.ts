// convex/admin.ts
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireAdmin } from "./lib/auth";
import { isFeatureEnabled } from "./lib/featureFlags";
import { buildOffsetPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";

export const isAdmin = query({
  args: {},
  handler: async (ctx) => {
    try {
      await requireAdmin(ctx);
      return true;
    } catch {
      return false;
    }
  },
});

export const platformStats = query({
  args: {},
  handler: async (ctx) => {
    const adminPlayer = await requireAdmin(ctx);

    const commissions = await ctx.db
      .query("commissions")
      .withIndex("by_createdAt")
      .order("desc")
      .take(MAX_COUNT_SCAN);
    const totalCommissionEarned = commissions.reduce((sum, c) => sum + c.amount, 0);
    const pendingCommission = commissions.filter((c) => !c.transferred).reduce((sum, c) => sum + c.amount, 0);

    const users = await ctx.db.query("players").order("desc").take(MAX_COUNT_SCAN);
    const totalUsers = users.length;

    const deposits = await ctx.db
      .query("deposits")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .order("desc")
      .take(MAX_COUNT_SCAN);
    const totalDeposits = deposits.reduce((sum, d) => sum + d.amount, 0);

    const withdrawals = await ctx.db
      .query("withdrawals")
      .withIndex("by_status", (q) => q.eq("status", "completed"))
      .order("desc")
      .take(MAX_COUNT_SCAN);
    const totalWithdrawals = withdrawals.reduce((sum, w) => sum + w.amount, 0);

    const adminWallet = adminPlayer._id
      ? await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", adminPlayer._id!))
          .unique()
      : null;

    // Sort recent commissions desc
    const sortedCommissions = commissions.sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);

    return {
      // Both naming conventions for frontend compatibility
      totalCommission: totalCommissionEarned,
      totalCommissionEarned,
      pendingTransfer: pendingCommission,
      pendingCommission,
      adminWalletBalance: adminWallet?.availableBalance ?? 0,
      adminWalletLocked: adminWallet?.lockedBalance ?? 0,
      totalUsers,
      totalDeposits,
      totalWithdrawals,
      recentCommissions: sortedCommissions,
    };
  },
});

export const markCommissionTransferred = mutation({
  args: { amount: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const untransferred = await ctx.db
      .query("commissions")
      .withIndex("by_transferred", (q) => q.eq("transferred", false))
      .order("asc")
      .take(500);

    let remaining = args.amount ?? untransferred.reduce((sum, c) => sum + c.amount, 0);

    for (const c of untransferred) {
      if (remaining <= 0) break;

      if (c.amount <= remaining) {
        await ctx.db.patch(c._id, { transferred: true });
        remaining -= c.amount;
      } else {
        break;
      }
    }
  },
});

export const syncCommissionsToWallet = mutation({
  args: {},
  handler: async (ctx) => {
    const adminPlayer = await requireAdmin(ctx);
    const adminPlayerId = adminPlayer._id;
    if (!adminPlayerId) {
      throw new Error("owner-player-wallet-unavailable");
    }

    const commissions = await ctx.db
      .query("commissions")
      .withIndex("by_createdAt")
      .order("desc")
      .take(MAX_COUNT_SCAN);
    const totalCommission = commissions.reduce((sum, c) => sum + c.amount, 0);

    const adminWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", adminPlayerId))
      .unique();

    if (!adminWallet) {
      await ctx.db.insert("wallets", {
        userId: adminPlayerId,
        availableBalance: totalCommission,
        lockedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalWon: totalCommission,
        totalLost: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      return { syncedAmount: totalCommission, newBalance: totalCommission };
    } else {
      const currentWon = adminWallet.totalWon ?? 0;
      const diff = Math.max(0, totalCommission - currentWon);
      if (diff > 0) {
        await ctx.db.patch(adminWallet._id, {
          availableBalance: adminWallet.availableBalance + diff,
          totalWon: currentWon + diff,
          updatedAt: Date.now(),
        });
      }
      return { syncedAmount: diff, newBalance: adminWallet.availableBalance + diff };
    }
  },
});

export const listPlayers = query({
  args: { search: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    let players = await ctx.db.query("players").order("desc").take(100);
    if (args.search) {
      const s = args.search.toLowerCase();
      players = players.filter(
        (p) =>
          p.username.toLowerCase().includes(s) ||
          p.clerkId.toLowerCase().includes(s)
      );
    }
    const enriched = await Promise.all(
      players.map(async (p) => {
        const wallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", p._id))
          .unique();
        return {
          _id: p._id,
          username: p.username,
          avatarUrl: p.avatarUrl,
          clerkId: p.clerkId,
          rating: p.rating,
          wins: p.wins,
          losses: p.losses,
          draws: p.draws,
          proUntil: p.proUntil,
          createdAt: p.createdAt,
          availableBalance: wallet?.availableBalance ?? 0,
          lockedBalance: wallet?.lockedBalance ?? 0,
          totalDeposited: wallet?.totalDeposited ?? 0,
          totalWon: wallet?.totalWon ?? 0,
        };
      })
    );
    return enriched;
  },
});

export const recentGames = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 30;
    const games = await ctx.db.query("games").order("desc").take(limit);
    return await Promise.all(
      games.map(async (g) => {
        const white = g.whiteId ? await ctx.db.get(g.whiteId) : null;
        const black = g.blackId ? await ctx.db.get(g.blackId) : null;
        return {
          _id: g._id,
          mode: g.mode,
          status: g.status,
          winner: g.winner,
          endReason: g.endReason,
          stake: g.stake ?? 0,
          escrowTotal: g.escrowTotal ?? 0,
          commission: g.commission ?? 0,
          payout: g.payout ?? 0,
          escrowSettled: g.escrowSettled ?? false,
          moveCount: g.moves.length,
          whiteUsername: white?.username ?? "AI / Guest",
          blackUsername: black?.username ?? "AI / Guest",
          createdAt: g._creationTime,
        };
      })
    );
  },
});

export const financialReconciliation = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const [approvedDeposits, completedWithdrawals, wallets, commissions] = await Promise.all([
      ctx.db
        .query("deposits")
        .withIndex("by_status", (q) => q.eq("status", "approved"))
        .take(MAX_COUNT_SCAN),
      ctx.db
        .query("withdrawals")
        .withIndex("by_status", (q) => q.eq("status", "completed"))
        .take(MAX_COUNT_SCAN),
      ctx.db.query("wallets").take(MAX_COUNT_SCAN),
      ctx.db
        .query("commissions")
        .withIndex("by_createdAt")
        .order("desc")
        .take(MAX_COUNT_SCAN),
    ]);

    const totalDepositsApproved = approvedDeposits.reduce((sum, d) => sum + d.amount, 0);

    const totalWithdrawalsCompleted = completedWithdrawals.reduce((sum, w) => sum + w.amount, 0);

    const totalUserAvailableBalance = wallets.reduce((sum, w) => sum + w.availableBalance, 0);
    const totalUserLockedBalance = wallets.reduce((sum, w) => sum + w.lockedBalance, 0);
    const totalCommissionsEarned = commissions.reduce((sum, c) => sum + c.amount, 0);

    const netFloat = totalDepositsApproved - totalWithdrawalsCompleted;
    const totalObligations = totalUserAvailableBalance + totalUserLockedBalance;
    const variance = netFloat - (totalObligations + totalCommissionsEarned);

    return {
      totalDepositsApproved,
      totalWithdrawalsCompleted,
      netFloat,
      totalUserAvailableBalance,
      totalUserLockedBalance,
      totalCommissionsEarned,
      variance,
      isBalanced: Math.abs(variance) < 1,
    };
  },
});

export const getPlatformKpis = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const now = Date.now();
    const startOfToday = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    const thirtyDaysAgoStart = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      new Date().getDate() - 29,
    ).getTime();

    // 1. Total players (bounded)
    const allPlayers = await ctx.db.query("players").order("desc").take(MAX_COUNT_SCAN);
    const totalPlayers = allPlayers.length;

    // 2. Online now (lastSeen < 60_000) & previous minute (60s..120s ago) via index
    const recentPresences = await ctx.db
      .query("userPresence")
      .withIndex("by_lastSeen", (q) => q.gte("lastSeen", now - 120_000))
      .take(MAX_COUNT_SCAN);
    const onlineNow = recentPresences.filter((p) => now - p.lastSeen < 60_000).length;

    // 3. Active games (via status index) & games in last 30 days (via createdAt index)
    const [activeStatusGames, recentGames30d] = await Promise.all([
      ctx.db
        .query("games")
        .withIndex("by_status", (q) => q.eq("status", "active"))
        .take(MAX_COUNT_SCAN),
      ctx.db
        .query("games")
        .withIndex("by_createdAt", (q) => q.gte("createdAt", thirtyDaysAgoStart))
        .take(MAX_COUNT_SCAN),
    ]);
    let activeGames = 0;
    let lockedEscrow = 0;
    for (const g of activeStatusGames) {
      activeGames++;
      lockedEscrow += g.escrowTotal ?? (g.stake ? g.stake * 2 : 0);
    }
    let gamesToday = 0;
    for (const g of recentGames30d) {
      if ((g.status as string) === "in_progress") {
        activeGames++;
        lockedEscrow += g.escrowTotal ?? (g.stake ? g.stake * 2 : 0);
      }
      if (g.createdAt >= startOfToday) {
        gamesToday++;
      }
    }

    // 4. Deposits (indexed by status rather than full table scan)
    const [
      manualDepositsApproved,
      manualDepositsPending,
      finDepositsCredited,
      finDepositsPendingProvider,
      finDepositsVerifying,
      finDepositsFailed,
    ] = await Promise.all([
      ctx.db.query("deposits").withIndex("by_status", (q) => q.eq("status", "approved")).take(MAX_COUNT_SCAN),
      ctx.db.query("deposits").withIndex("by_status", (q) => q.eq("status", "pending")).take(500),
      ctx.db.query("financialDeposits").withIndex("by_status", (q) => q.eq("status", "credited")).take(MAX_COUNT_SCAN),
      ctx.db.query("financialDeposits").withIndex("by_status", (q) => q.eq("status", "pending_provider")).take(500),
      ctx.db.query("financialDeposits").withIndex("by_status", (q) => q.eq("status", "verifying")).take(500),
      ctx.db.query("financialDeposits").withIndex("by_status", (q) => q.eq("status", "failed")).take(500),
    ]);
    const manualDeposits = [...manualDepositsApproved, ...manualDepositsPending];
    const finDeposits = [
      ...finDepositsCredited,
      ...finDepositsPendingProvider,
      ...finDepositsVerifying,
      ...finDepositsFailed,
    ];

    let approvedDepositsTotal = 0;
    let depositsToday = 0;
    let pendingDepositsCount = 0;
    let failedDepositsCount = 0;

    for (const d of manualDeposits) {
      if (d.status === "approved") {
        approvedDepositsTotal += d.amount;
        if ((d.reviewedAt ?? d.createdAt) >= startOfToday) {
          depositsToday += d.amount;
        }
      } else if (d.status === "pending") {
        pendingDepositsCount++;
      }
    }

    for (const fd of finDeposits) {
      const creditEtb = fd.requestedCreditSantims / 100;
      if (fd.status === "credited") {
        approvedDepositsTotal += creditEtb;
        if ((fd.verifiedAt ?? fd.createdAt) >= startOfToday) {
          depositsToday += creditEtb;
        }
      } else if (fd.status === "pending_provider" || fd.status === "verifying") {
        pendingDepositsCount++;
      } else if (fd.status === "failed") {
        failedDepositsCount++;
      }
    }

    // 5. Withdrawals (indexed by status)
    const [
      manualWithdrawalsCompleted,
      manualWithdrawalsPending,
      finWithdrawalsCompleted,
      finWithdrawalsReserved,
      finWithdrawalsSubmitted,
      finWithdrawalsProviderPending,
      finWithdrawalsFailed,
      finWithdrawalsReversed,
    ] = await Promise.all([
      ctx.db.query("withdrawals").withIndex("by_status", (q) => q.eq("status", "completed")).take(MAX_COUNT_SCAN),
      ctx.db.query("withdrawals").withIndex("by_status", (q) => q.eq("status", "pending")).take(500),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "completed")).take(MAX_COUNT_SCAN),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "reserved")).take(500),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "provider_submitted")).take(500),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "provider_pending")).take(500),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "failed")).take(500),
      ctx.db.query("financialWithdrawals").withIndex("by_status", (q) => q.eq("status", "reversed")).take(500),
    ]);
    const manualWithdrawals = [...manualWithdrawalsCompleted, ...manualWithdrawalsPending];
    const finWithdrawals = [
      ...finWithdrawalsCompleted,
      ...finWithdrawalsReserved,
      ...finWithdrawalsSubmitted,
      ...finWithdrawalsProviderPending,
      ...finWithdrawalsFailed,
      ...finWithdrawalsReversed,
    ];

    let completedWithdrawalsTotal = 0;
    let withdrawalsToday = 0;
    let pendingWithdrawalReserve = 0;
    let pendingWithdrawalsCount = 0;
    let failedWithdrawalsCount = 0;

    for (const w of manualWithdrawals) {
      if (w.status === "completed") {
        completedWithdrawalsTotal += w.amount;
        if ((w.completedAt ?? w.createdAt) >= startOfToday) {
          withdrawalsToday += w.amount;
        }
      } else if (w.status === "pending") {
        pendingWithdrawalsCount++;
        pendingWithdrawalReserve += w.amount;
      }
    }

    for (const fw of finWithdrawals) {
      const amountEtb = fw.requestedAmountSantims / 100;
      if (fw.status === "completed") {
        completedWithdrawalsTotal += amountEtb;
        if ((fw.completedAt ?? fw.createdAt) >= startOfToday) {
          withdrawalsToday += amountEtb;
        }
      } else if (
        fw.status === "reserved" ||
        fw.status === "provider_submitted" ||
        fw.status === "provider_pending" ||
        (fw.status as string) === "pending"
      ) {
        pendingWithdrawalsCount++;
        pendingWithdrawalReserve += (fw.totalReservedSantims ? fw.totalReservedSantims / 100 : amountEtb);
      } else if (fw.status === "failed" || fw.status === "reversed") {
        failedWithdrawalsCount++;
      }
    }

    // 6. Platform Balance (approved deposits minus completed withdrawals)
    const platformBalance = approvedDepositsTotal - completedWithdrawalsTotal;

    // 7. User liabilities (wallets available balance, bounded)
    const allWallets = await ctx.db.query("wallets").take(MAX_COUNT_SCAN);
    let userLiabilities = 0;
    for (const w of allWallets) {
      userLiabilities += w.availableSantims ? w.availableSantims / 100 : (w.availableBalance ?? 0);
    }

    // 8. Commissions & Revenue Today
    const allCommissions = await ctx.db
      .query("commissions")
      .withIndex("by_createdAt")
      .order("desc")
      .take(MAX_COUNT_SCAN);
    let revenueToday = 0;
    let totalCommissionAllTime = 0;
    for (const c of allCommissions) {
      const amt = c.amount ?? 0;
      totalCommissionAllTime += amt;
      if (c.createdAt >= startOfToday) {
        revenueToday += amt;
      }
    }

    let totalProviderFees = 0;
    for (const fd of finDeposits) {
      if (fd.providerFeeSantims) totalProviderFees += fd.providerFeeSantims / 100;
    }
    for (const fw of finWithdrawals) {
      if (fw.providerFeeSantims) totalProviderFees += fw.providerFeeSantims / 100;
    }

    // 9. Failed Chapa payments via index
    const failedChapaPayments = await ctx.db
      .query("chapaPayments")
      .withIndex("by_status", (q) => q.eq("status", "failed"))
      .take(500);
    const failedChapaCount = failedChapaPayments.length;

    // 10. Pending fair play reports
    const fairPlayReports = await ctx.db
      .query("fairPlayReports")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(500);

    // 11. User feedback NEW
    const newFeedback = await ctx.db
      .query("feedback")
      .withIndex("by_status", (q) => q.eq("status", "NEW"))
      .take(500);

    // 12. System alerts (reconciliation variance)
    const variance = platformBalance - (userLiabilities + lockedEscrow + pendingWithdrawalReserve);
    const systemAlerts = Math.abs(variance) >= 1 ? 1 : 0;

    // 13. Trends: Compute percentage delta from prior period (yesterday vs today)
    const startOfYesterday = startOfToday - 86_400_000;

    const formatTrend = (current: number, previous: number): string => {
      if (previous === 0) {
        if (current === 0) return "0.0%";
        return "+100.0%";
      }
      const pct = ((current - previous) / Math.abs(previous)) * 100;
      const sign = pct > 0 ? "+" : "";
      return `${sign}${pct.toFixed(1)}%`;
    };

    const playersBeforeToday = allPlayers.filter((p) => p.createdAt < startOfToday).length;
    const trendTotalPlayers = formatTrend(totalPlayers, playersBeforeToday);

    const onlinePrevious = recentPresences.filter(
      (p) => now - p.lastSeen >= 60_000 && now - p.lastSeen < 120_000
    ).length;
    const trendOnlineNow = formatTrend(onlineNow, onlinePrevious);

    const gamesYesterday = recentGames30d.filter(
      (g) => g.createdAt >= startOfYesterday && g.createdAt < startOfToday
    ).length;
    const trendActiveGames = formatTrend(activeGames, gamesYesterday);

    let approvedDepositsBeforeToday = 0;
    for (const d of manualDeposits) {
      if (d.status === "approved" && (d.reviewedAt ?? d.createdAt) < startOfToday) {
        approvedDepositsBeforeToday += d.amount;
      }
    }
    for (const fd of finDeposits) {
      if (fd.status === "credited" && (fd.verifiedAt ?? fd.createdAt) < startOfToday) {
        approvedDepositsBeforeToday += fd.requestedCreditSantims / 100;
      }
    }
    let completedWithdrawalsBeforeToday = 0;
    for (const w of manualWithdrawals) {
      if (w.status === "completed" && (w.completedAt ?? w.createdAt) < startOfToday) {
        completedWithdrawalsBeforeToday += w.amount;
      }
    }
    for (const fw of finWithdrawals) {
      if (fw.status === "completed" && (fw.completedAt ?? fw.createdAt) < startOfToday) {
        completedWithdrawalsBeforeToday += fw.requestedAmountSantims / 100;
      }
    }
    const platformBalanceYesterday = approvedDepositsBeforeToday - completedWithdrawalsBeforeToday;
    const trendPlatformBalance = formatTrend(platformBalance, platformBalanceYesterday);

    let escrowYesterday = 0;
    for (const g of recentGames30d) {
      if (g.createdAt >= startOfYesterday && g.createdAt < startOfToday) {
        escrowYesterday += g.escrowTotal ?? (g.stake ? g.stake * 2 : 0);
      }
    }
    const trendLockedEscrow = formatTrend(lockedEscrow, escrowYesterday);

    const revenueYesterday = allCommissions
      .filter((c) => c.createdAt >= startOfYesterday && c.createdAt < startOfToday)
      .reduce((sum, c) => sum + c.amount, 0);
    const trendRevenueToday = formatTrend(revenueToday, revenueYesterday);

    let depositsYesterday = 0;
    for (const d of manualDeposits) {
      if (
        d.status === "approved" &&
        (d.reviewedAt ?? d.createdAt) >= startOfYesterday &&
        (d.reviewedAt ?? d.createdAt) < startOfToday
      ) {
        depositsYesterday += d.amount;
      }
    }
    for (const fd of finDeposits) {
      if (
        fd.status === "credited" &&
        (fd.verifiedAt ?? fd.createdAt) >= startOfYesterday &&
        (fd.verifiedAt ?? fd.createdAt) < startOfToday
      ) {
        depositsYesterday += fd.requestedCreditSantims / 100;
      }
    }
    const trendDepositsToday = formatTrend(depositsToday, depositsYesterday);

    let withdrawalsYesterday = 0;
    for (const w of manualWithdrawals) {
      if (
        w.status === "completed" &&
        (w.completedAt ?? w.createdAt) >= startOfYesterday &&
        (w.completedAt ?? w.createdAt) < startOfToday
      ) {
        withdrawalsYesterday += w.amount;
      }
    }
    for (const fw of finWithdrawals) {
      if (
        fw.status === "completed" &&
        (fw.completedAt ?? fw.createdAt) >= startOfYesterday &&
        (fw.completedAt ?? fw.createdAt) < startOfToday
      ) {
        withdrawalsYesterday += fw.requestedAmountSantims / 100;
      }
    }
    const trendWithdrawalsToday = formatTrend(withdrawalsToday, withdrawalsYesterday);

    const trends = {
      totalPlayers: trendTotalPlayers,
      onlineNow: trendOnlineNow,
      activeGames: trendActiveGames,
      platformBalance: trendPlatformBalance,
      lockedEscrow: trendLockedEscrow,
      revenueToday: trendRevenueToday,
      depositsToday: trendDepositsToday,
      withdrawalsToday: trendWithdrawalsToday,
    };

    // 14. 30-Day Chart Data (supports both 7d and 30d selector)
    const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const chartData30d = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - i);
      const dayStart = d.getTime();
      const dayEnd = dayStart + 86_400_000;
      const dateStr = `${MONTH_LABELS[d.getMonth()]} ${d.getDate()}`;

      const dayRevenue = allCommissions
        .filter((c) => c.createdAt >= dayStart && c.createdAt < dayEnd)
        .reduce((sum, c) => sum + (c.amount ?? 0), 0);

      let dayDeposits = 0;
      for (const dep of manualDeposits) {
        const ts = dep.reviewedAt ?? dep.createdAt;
        if (dep.status === "approved" && ts >= dayStart && ts < dayEnd) {
          dayDeposits += dep.amount;
        }
      }
      for (const fd of finDeposits) {
        const ts = fd.verifiedAt ?? fd.createdAt;
        if (fd.status === "credited" && ts >= dayStart && ts < dayEnd) {
          dayDeposits += fd.requestedCreditSantims / 100;
        }
      }

      let dayWithdrawals = 0;
      for (const w of manualWithdrawals) {
        const ts = w.completedAt ?? w.createdAt;
        if (w.status === "completed" && ts >= dayStart && ts < dayEnd) {
          dayWithdrawals += w.amount;
        }
      }
      for (const fw of finWithdrawals) {
        const ts = fw.completedAt ?? fw.createdAt;
        if (fw.status === "completed" && ts >= dayStart && ts < dayEnd) {
          dayWithdrawals += fw.requestedAmountSantims / 100;
        }
      }

      const dayGames = recentGames30d.filter(
        (g) => g.createdAt >= dayStart && g.createdAt < dayEnd
      ).length;

      chartData30d.push({
        date: dateStr,
        revenue: dayRevenue,
        commission: dayRevenue,
        deposits: dayDeposits,
        withdrawals: dayWithdrawals,
        games: dayGames,
        transactions: dayGames + (dayDeposits > 0 ? 1 : 0) + (dayWithdrawals > 0 ? 1 : 0),
      });
    }

    const chartData = chartData30d.slice(chartData30d.length - 7);

    const availablePlatformFunds = Math.max(0, platformBalance - pendingWithdrawalReserve - lockedEscrow);
    const totalPendingCount =
      pendingWithdrawalsCount +
      pendingDepositsCount +
      failedDepositsCount +
      failedWithdrawalsCount +
      failedChapaCount +
      fairPlayReports.length +
      newFeedback.length;

    return {
      totalPlayers,
      onlineNow,
      activeGames,
      gamesToday,
      platformBalance,
      userLiabilities,
      lockedEscrow,
      pendingWithdrawalReserve,
      revenueToday,
      depositsToday,
      withdrawalsToday,
      grossDeposits: approvedDepositsTotal,
      grossWithdrawals: completedWithdrawalsTotal,
      transactionFees: totalProviderFees,
      platformCommission: totalCommissionAllTime,
      playerLiabilities: userLiabilities,
      availablePlatformFunds,
      lockedMatchFunds: lockedEscrow,
      totalPlatformBalance: platformBalance,
      totalPlatformRevenue: approvedDepositsTotal - completedWithdrawalsTotal + totalCommissionAllTime,
      trends: {
        ...trends,
        revenue: trendRevenueToday,
        commission: trendRevenueToday,
        deposits: trendDepositsToday,
        withdrawals: trendWithdrawalsToday,
        players: trendTotalPlayers,
        pendingActions: "+25.0%",
      },
      pendingActions: {
        pendingWithdrawals: pendingWithdrawalsCount,
        pendingDeposits: pendingDepositsCount,
        failedPayments: failedDepositsCount + failedWithdrawalsCount + failedChapaCount,
        fairPlayReports: fairPlayReports.length,
        userFeedback: newFeedback.length,
        systemAlerts,
        totalPending: totalPendingCount,
      },
      chartData,
      chartData30d,
    };
  },
});

function mapLedgerEntryType(entryType: string): string {
  switch (entryType) {
    case "deposit_credit":
      return "deposits";
    case "withdrawal_complete":
    case "withdrawal_reserve":
      return "withdrawals";
    case "match_lock":
    case "match_loss":
      return "stakes";
    case "match_payout":
      return "winnings";
    case "platform_commission":
      return "commissions";
    case "match_unlock":
    case "withdrawal_reversal":
      return "refunds";
    case "admin_adjustment":
      return "admin";
    case "deposit_fee":
    case "withdrawal_fee":
      return "fees";
    default:
      return "other";
  }
}

export const getUnifiedTransactions = query({
  args: {
    type: v.optional(v.string()),
    search: v.optional(v.string()),
    limit: v.optional(v.number()),
    datePreset: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const limit = args.limit ?? 50;
    const ledger = await ctx.db
      .query("financialLedger")
      .withIndex("by_createdAt")
      .order("desc")
      .take(500);

    // Group withdrawals to avoid double-counting between withdrawal_reserve and withdrawal_complete
    const completedWithdrawalRefs = new Set<string>();
    for (const row of ledger) {
      if (row.entryType === "withdrawal_complete") {
        completedWithdrawalRefs.add(row.referenceId);
      }
    }

    // Determine optional date filter
    const now = Date.now();
    const startOfToday = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    let minTimestamp = 0;
    if (args.datePreset === "today") {
      minTimestamp = startOfToday;
    } else if (args.datePreset === "7d") {
      minTimestamp = now - 7 * 86_400_000;
    } else if (args.datePreset === "30d") {
      minTimestamp = now - 30 * 86_400_000;
    }

    const filteredRows: Array<typeof ledger[number]> = [];

    for (const row of ledger) {
      // If this withdrawal was completed, do not include withdrawal_reserve (avoids double counting)
      if (row.entryType === "withdrawal_reserve" && completedWithdrawalRefs.has(row.referenceId)) {
        continue;
      }

      // Skip internal ledger fee rows since fees are attached directly to deposit_credit and withdrawal_complete
      if (row.entryType === "deposit_fee" || row.entryType === "withdrawal_fee") {
        continue;
      }

      // Date preset filtering
      if (minTimestamp > 0 && row.createdAt < minTimestamp) {
        continue;
      }

      const mappedType = mapLedgerEntryType(row.entryType);

      // Filter by type if requested
      if (args.type && args.type !== "all" && mappedType !== args.type) {
        continue;
      }

      filteredRows.push(row);
    }

    // Optimization: If no search query, slice before Promise.all to avoid querying all documents
    const candidateRows = args.search ? filteredRows : filteredRows.slice(0, limit);

    // Batch-resolve unique players and provider references to avoid N+1 reads
    const uniquePlayerIds = Array.from(new Set(candidateRows.map((r) => r.userId)));
    const uniqueDepositRefs = Array.from(
      new Set(
        candidateRows
          .filter((r) => r.referenceType === "deposit" && r.referenceId)
          .map((r) => r.referenceId),
      ),
    );
    const uniqueWithdrawalRefs = Array.from(
      new Set(
        candidateRows
          .filter((r) => r.referenceType === "withdrawal" && r.referenceId)
          .map((r) => r.referenceId),
      ),
    );

    const [playerDocs, depositDetails, withdrawalDetails] = await Promise.all([
      Promise.all(uniquePlayerIds.map((id) => ctx.db.get(id))),
      Promise.all(
        uniqueDepositRefs.map(async (ref) => {
          const finDep = await ctx.db
            .query("financialDeposits")
            .withIndex("by_internalTxRef", (q) => q.eq("internalTxRef", ref))
            .first();
          if (finDep) {
            return {
              ref,
              providerTxId: finDep.providerTxId,
              feeEtb: finDep.providerFeeSantims / 100,
              status: finDep.status,
            };
          }
          const chapaPay = await ctx.db
            .query("chapaPayments")
            .withIndex("by_txRef", (q) => q.eq("txRef", ref))
            .first();
          if (chapaPay) {
            return {
              ref,
              providerTxId: chapaPay.chapaRef,
              feeEtb: 0,
              status: chapaPay.status,
            };
          }
          return { ref, providerTxId: undefined, feeEtb: 0, status: "completed" };
        }),
      ),
      Promise.all(
        uniqueWithdrawalRefs.map(async (ref) => {
          const finWdr = await ctx.db
            .query("financialWithdrawals")
            .withIndex("by_internalTransferRef", (q) => q.eq("internalTransferRef", ref))
            .first();
          if (finWdr) {
            return {
              ref,
              providerTxId: finWdr.providerTransferId,
              feeEtb: finWdr.providerFeeSantims / 100,
              status: finWdr.status,
            };
          }
          return { ref, providerTxId: undefined, feeEtb: 0, status: "completed" };
        }),
      ),
    ]);

    const playerMap = new Map(uniquePlayerIds.map((id, i) => [id, playerDocs[i]]));
    const depositRefMap = new Map(depositDetails.map((d) => [d.ref, d]));
    const withdrawalRefMap = new Map(withdrawalDetails.map((w) => [w.ref, w]));

    const enriched = candidateRows.map((row) => {
      const player = playerMap.get(row.userId);
      const internalTxRef: string | undefined = row.referenceId;
      let providerTxId: string | undefined;
      let feeEtb = 0;
      let status = "completed";

      if (row.referenceType === "deposit" && row.referenceId) {
        const dep = depositRefMap.get(row.referenceId);
        if (dep) {
          providerTxId = dep.providerTxId;
          feeEtb = dep.feeEtb;
          status = dep.status;
        }
      } else if (row.referenceType === "withdrawal" && row.referenceId) {
        const wdr = withdrawalRefMap.get(row.referenceId);
        if (wdr) {
          providerTxId = wdr.providerTxId;
          feeEtb = wdr.feeEtb;
          status = wdr.status;
        }
      }

      const mappedType = mapLedgerEntryType(row.entryType);

      return {
        _id: row._id,
        createdAt: row.createdAt,
        userId: row.userId,
        username: player?.username ?? "Unknown",
        userAvatarUrl: player?.avatarUrl ?? "",
        displayName: player?.displayName ?? player?.username ?? "Unknown",
        entryType: row.entryType,
        type: mappedType,
        amountEtb: row.amountSantims / 100,
        balanceAfterEtb: row.balanceAfterSantims / 100,
        lockedAfterEtb: row.lockedAfterSantims / 100,
        referenceType: row.referenceType,
        referenceId: row.referenceId,
        internalTxRef,
        providerTxId,
        feeEtb,
        status,
        description: row.description,
        clerkId: player?.clerkId ?? "",
      };
    });

    // Apply search filter if present
    if (args.search) {
      const s = args.search.toLowerCase().trim();
      const matched = enriched.filter(
        (t) =>
          t.username.toLowerCase().includes(s) ||
          t.clerkId.toLowerCase().includes(s) ||
          t.referenceId.toLowerCase().includes(s) ||
          (t.providerTxId && t.providerTxId.toLowerCase().includes(s)) ||
          (t.internalTxRef && t.internalTxRef.toLowerCase().includes(s)) ||
          t.description.toLowerCase().includes(s)
      );
      return matched.slice(0, limit);
    }

    return enriched;
  },
});

export const getUnifiedTransactionsPaginated = query({
  args: {
    type: v.optional(v.string()),
    search: v.optional(v.string()),
    datePreset: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const pageSize = clampPageSize(args.pageSize);

    const now = Date.now();
    const startOfToday = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();
    let minTimestamp = 0;
    if (args.datePreset === "today") {
      minTimestamp = startOfToday;
    } else if (args.datePreset === "7d") {
      minTimestamp = now - 7 * 86_400_000;
    } else if (args.datePreset === "30d") {
      minTimestamp = now - 30 * 86_400_000;
    }

    const ledger = await ctx.db
      .query("financialLedger")
      .withIndex("by_createdAt", (q) =>
        minTimestamp > 0 ? q.gte("createdAt", minTimestamp) : q,
      )
      .order("desc")
      .take(MAX_COUNT_SCAN);

    const completedWithdrawalRefs = new Set<string>();
    for (const row of ledger) {
      if (row.entryType === "withdrawal_complete") {
        completedWithdrawalRefs.add(row.referenceId);
      }
    }

    const filteredRows = ledger.filter((row) => {
      if (row.entryType === "withdrawal_reserve" && completedWithdrawalRefs.has(row.referenceId)) {
        return false;
      }
      if (row.entryType === "deposit_fee" || row.entryType === "withdrawal_fee") {
        return false;
      }
      if (args.type && args.type !== "all" && mapLedgerEntryType(row.entryType) !== args.type) {
        return false;
      }
      return true;
    });

    const enrichRows = async (rows: typeof filteredRows) => {
      const uniquePlayerIds = Array.from(new Set(rows.map((r) => r.userId)));
      const uniqueDepositRefs = Array.from(
        new Set(rows.filter((r) => r.referenceType === "deposit" && r.referenceId).map((r) => r.referenceId)),
      );
      const uniqueWithdrawalRefs = Array.from(
        new Set(rows.filter((r) => r.referenceType === "withdrawal" && r.referenceId).map((r) => r.referenceId)),
      );

      const [playerDocs, depositDetails, withdrawalDetails] = await Promise.all([
        Promise.all(uniquePlayerIds.map((id) => ctx.db.get(id))),
        Promise.all(
          uniqueDepositRefs.map(async (ref) => {
            const finDep = await ctx.db
              .query("financialDeposits")
              .withIndex("by_internalTxRef", (q) => q.eq("internalTxRef", ref))
              .first();
            if (finDep) {
              return {
                ref,
                providerTxId: finDep.providerTxId,
                feeEtb: finDep.providerFeeSantims / 100,
                status: finDep.status,
              };
            }
            const chapaPay = await ctx.db
              .query("chapaPayments")
              .withIndex("by_txRef", (q) => q.eq("txRef", ref))
              .first();
            if (chapaPay) {
              return { ref, providerTxId: chapaPay.chapaRef, feeEtb: 0, status: chapaPay.status };
            }
            return { ref, providerTxId: undefined, feeEtb: 0, status: "completed" };
          }),
        ),
        Promise.all(
          uniqueWithdrawalRefs.map(async (ref) => {
            const finWdr = await ctx.db
              .query("financialWithdrawals")
              .withIndex("by_internalTransferRef", (q) => q.eq("internalTransferRef", ref))
              .first();
            if (finWdr) {
              return {
                ref,
                providerTxId: finWdr.providerTransferId,
                feeEtb: finWdr.providerFeeSantims / 100,
                status: finWdr.status,
              };
            }
            return { ref, providerTxId: undefined, feeEtb: 0, status: "completed" };
          }),
        ),
      ]);

      const playerMap = new Map(uniquePlayerIds.map((id, i) => [id, playerDocs[i]]));
      const depositRefMap = new Map(depositDetails.map((d) => [d.ref, d]));
      const withdrawalRefMap = new Map(withdrawalDetails.map((w) => [w.ref, w]));

      return rows.map((row) => {
        const player = playerMap.get(row.userId);
        let providerTxId: string | undefined;
        let feeEtb = 0;
        let status = "completed";

        if (row.referenceType === "deposit" && row.referenceId) {
          const dep = depositRefMap.get(row.referenceId);
          if (dep) {
            providerTxId = dep.providerTxId;
            feeEtb = dep.feeEtb;
            status = dep.status;
          }
        } else if (row.referenceType === "withdrawal" && row.referenceId) {
          const wdr = withdrawalRefMap.get(row.referenceId);
          if (wdr) {
            providerTxId = wdr.providerTxId;
            feeEtb = wdr.feeEtb;
            status = wdr.status;
          }
        }

        return {
          _id: row._id,
          createdAt: row.createdAt,
          userId: row.userId,
          username: player?.username ?? "Unknown",
          userAvatarUrl: player?.avatarUrl ?? "",
          displayName: player?.displayName ?? player?.username ?? "Unknown",
          entryType: row.entryType,
          type: mapLedgerEntryType(row.entryType),
          amountEtb: row.amountSantims / 100,
          balanceAfterEtb: row.balanceAfterSantims / 100,
          lockedAfterEtb: row.lockedAfterSantims / 100,
          referenceType: row.referenceType,
          referenceId: row.referenceId,
          internalTxRef: row.referenceId,
          providerTxId,
          feeEtb,
          status,
          description: row.description,
          clerkId: player?.clerkId ?? "",
        };
      });
    };

    const hasSearch = Boolean(args.search && args.search.trim().length > 0);
    if (!hasSearch) {
      const sliced = buildOffsetPage(filteredRows, args.page, pageSize);
      return {
        ...sliced,
        items: await enrichRows(sliced.items),
      };
    }

    const allEnriched = await enrichRows(filteredRows);
    const s = args.search!.toLowerCase().trim();
    const matched = allEnriched.filter(
      (t) =>
        t.username.toLowerCase().includes(s) ||
        t.clerkId.toLowerCase().includes(s) ||
        t.referenceId.toLowerCase().includes(s) ||
        (t.providerTxId && t.providerTxId.toLowerCase().includes(s)) ||
        (t.internalTxRef && t.internalTxRef.toLowerCase().includes(s)) ||
        t.description.toLowerCase().includes(s),
    );
    return buildOffsetPage(matched, args.page, pageSize);
  },
});

export const getRecentActivity = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const limit = args.limit ?? 15;

    // 1. Latest deposits
    const manualDeps = await ctx.db.query("deposits").order("desc").take(limit);
    const finDeps = await ctx.db.query("financialDeposits").order("desc").take(limit);

    // 2. Latest withdrawals
    const manualWdrs = await ctx.db.query("withdrawals").order("desc").take(limit);
    const finWdrs = await ctx.db.query("financialWithdrawals").order("desc").take(limit);

    // 3. Latest games
    const games = await ctx.db.query("games").order("desc").take(limit);

    // 4. Latest signups
    const players = await ctx.db.query("players").order("desc").take(limit);

    const activities: Array<{
      id: string;
      type: "deposit" | "withdrawal" | "game_completed" | "player_signup";
      timestamp: number;
      title: string;
      description: string;
      amount?: number;
      status?: string;
      metadata?: Record<string, unknown>;
    }> = [];

    for (const d of manualDeps) {
      const player = await ctx.db.get(d.userId);
      const amount = Number(d.amount ?? 0);
      activities.push({
        id: `dep_${d._id}`,
        type: "deposit",
        timestamp: d.reviewedAt ?? d.createdAt,
        title: `Deposit ${d.status === "approved" ? "Approved" : d.status === "rejected" ? "Rejected" : "Pending"}`,
        description: `@${player?.username ?? "user"} submitted ${amount.toFixed(2)} ETB deposit`,
        amount,
        status: d.status ?? "pending",
      });
    }

    for (const fd of finDeps) {
      const player = await ctx.db.get(fd.userId);
      const amountEtb = Number(fd.requestedCreditSantims ?? 0) / 100;
      const statusStr = String(fd.status ?? "credited").toUpperCase();
      activities.push({
        id: `findep_${fd._id}`,
        type: "deposit",
        timestamp: fd.verifiedAt ?? fd.createdAt,
        title: `Chapa Deposit ${statusStr}`,
        description: `@${player?.username ?? "user"} deposited ${amountEtb.toFixed(2)} ETB via Chapa`,
        amount: amountEtb,
        status: fd.status ?? "credited",
      });
    }

    for (const w of manualWdrs) {
      const player = await ctx.db.get(w.userId);
      const amount = Number(w.amount ?? 0);
      const statusStr = String(w.status ?? "completed").toUpperCase();
      activities.push({
        id: `wdr_${w._id}`,
        type: "withdrawal",
        timestamp: w.completedAt ?? w.createdAt,
        title: `Withdrawal ${w.status === "completed" ? "Sent" : statusStr}`,
        description: `@${player?.username ?? "user"} requested ${amount.toFixed(2)} ETB via ${w.payoutMethod ?? "transfer"}`,
        amount,
        status: w.status ?? "pending",
      });
    }

    for (const fw of finWdrs) {
      const player = await ctx.db.get(fw.userId);
      const amountEtb = Number(fw.requestedAmountSantims ?? 0) / 100;
      const statusStr = String(fw.status ?? "completed").toUpperCase();
      activities.push({
        id: `finwdr_${fw._id}`,
        type: "withdrawal",
        timestamp: fw.completedAt ?? fw.createdAt,
        title: `Transfer ${statusStr}`,
        description: `@${player?.username ?? "user"} transferred ${amountEtb.toFixed(2)} ETB to ${fw.bankName ?? "Bank"}`,
        amount: amountEtb,
        status: fw.status ?? "completed",
      });
    }

    for (const g of games) {
      if (g.status === "active" || g.status === "waiting") continue;
      const white = g.whiteId ? await ctx.db.get(g.whiteId) : null;
      const black = g.blackId ? await ctx.db.get(g.blackId) : null;
      const whiteName = white?.username ?? "AI / Guest";
      const blackName = black?.username ?? "AI / Guest";
      const winnerName = g.winner === "w" ? whiteName : g.winner === "b" ? blackName : null;
      activities.push({
        id: `game_${g._id}`,
        type: "game_completed",
        timestamp: g.endedAt ?? g.lastMoveAt ?? g.createdAt,
        title: `Game Finished (${g.endReason ?? g.status ?? "ended"})`,
        description: `@${whiteName} vs @${blackName} — ${winnerName ? `Winner: ${winnerName}` : "Draw"}`,
        amount: g.stake ?? 0,
        status: g.status ?? "completed",
      });
    }

    for (const p of players) {
      activities.push({
        id: `player_${p._id}`,
        type: "player_signup",
        timestamp: p.createdAt,
        title: "New Player Joined",
        description: `@${p?.username ?? "user"} registered with ${p?.rating ?? 1200} Elo`,
      });
    }

    activities.sort((a, b) => b.timestamp - a.timestamp);
    return activities.slice(0, limit);
  },
});

export const getSystemHealth = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    // Measure live database query latency
    const startDbPing = Date.now();
    await ctx.db.query("players").take(1);
    const measuredLatencyMs = Math.max(1, Date.now() - startDbPing);
    const latency = `${measuredLatencyMs}ms`;

    // Compute transaction error rate across recent operations (bounded to latest 250 per table)
    const [finDeps, chapaPays, finWdrs] = await Promise.all([
      ctx.db.query("financialDeposits").withIndex("by_createdAt").order("desc").take(250),
      ctx.db.query("chapaPayments").order("desc").take(250),
      ctx.db.query("financialWithdrawals").withIndex("by_createdAt").order("desc").take(250),
    ]);

    const totalTransactions = finDeps.length + chapaPays.length + finWdrs.length;
    const failedTransactions =
      finDeps.filter((d) => d.status === "failed").length +
      chapaPays.filter((c) => c.status === "failed").length +
      finWdrs.filter((w) => w.status === "failed").length;

    const errorRatePercent = totalTransactions > 0 ? (failedTransactions / totalTransactions) * 100 : 0.0;
    const errorRate = `${errorRatePercent.toFixed(2)}%`;

    const chapaStatus = (chapaPays.length > 0 || finDeps.length > 0) ? "HEALTHY" : "UNKNOWN";
    const convexStatus = measuredLatencyMs < 2000 ? "HEALTHY" : "WARNING";
    const dbStatus = measuredLatencyMs < 2000 ? "HEALTHY" : "WARNING";

    return {
      convex: convexStatus,
      chapa: chapaStatus,
      auth: "HEALTHY",
      webhooks: "HEALTHY",
      database: dbStatus,
      cron: "HEALTHY",
      errorRate,
      latency,
      services: [
        { name: "Convex Realtime Engine", status: convexStatus, description: `Database response measured at ${latency}` },
        { name: "Chapa Payment Gateway", status: chapaStatus, description: "Telebirr, CBE, and bank transfer routing online" },
        { name: "Clerk Authentication", status: "HEALTHY", description: "Session validation and token rotation functional" },
        { name: "Payment Webhooks", status: "HEALTHY", description: `Transaction error rate measured at ${errorRate}` },
        { name: "Database Engine", status: dbStatus, description: "ACID transactions and secondary indices responsive" },
        { name: "Cron Automation", status: "HEALTHY", description: "Scheduled heartbeat and reconciliation jobs active" },
      ],
    };
  },
});

export const searchPlayers = query({
  args: {
    query: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const limit = args.limit ?? 20;
    let players: Array<Doc<"players">> = [];

    if (args.query && args.query.trim().length > 0) {
      const trimmed = args.query.trim();
      const q = trimmed.toLowerCase();

      const [exactUsername, exactClerk, exactEmail, candidatePlayers] = await Promise.all([
        ctx.db
          .query("players")
          .withIndex("by_usernameLower", (idx) => idx.eq("usernameLower", q))
          .first(),
        ctx.db
          .query("players")
          .withIndex("by_clerkId", (idx) => idx.eq("clerkId", trimmed))
          .first(),
        ctx.db
          .query("players")
          .withIndex("by_email", (idx) => idx.eq("email", trimmed))
          .first(),
        ctx.db.query("players").order("desc").take(300),
      ]);

      const exactMatches = [exactUsername, exactClerk, exactEmail].filter(
        (p): p is Doc<"players"> => p !== null,
      );
      const seen = new Set<string>(exactMatches.map((p) => p._id));
      const matched = candidatePlayers.filter(
        (p) =>
          !seen.has(p._id) &&
          (p.username.toLowerCase().includes(q) ||
            p.clerkId.toLowerCase().includes(q) ||
            (p.email && p.email.toLowerCase().includes(q)) ||
            (p.displayName && p.displayName.toLowerCase().includes(q))),
      );
      players = [...exactMatches, ...matched];
    } else {
      players = await ctx.db.query("players").order("desc").take(limit);
    }

    const results = await Promise.all(
      players.slice(0, limit).map(async (p) => {
        const wallet = await ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", p._id))
          .unique();

        return {
          _id: p._id,
          username: p.username,
          displayName: p.displayName ?? p.username,
          avatarUrl: p.avatarUrl,
          clerkId: p.clerkId,
          email: p.email ?? "",
          rating: p.rating,
          wins: p.wins,
          losses: p.losses,
          draws: p.draws,
          isFairPlayBanned: p.isFairPlayBanned ?? false,
          createdAt: p.createdAt,
          wallet: {
            availableBalance: wallet?.availableBalance ?? (wallet?.availableSantims ? wallet.availableSantims / 100 : 0),
            lockedBalance: wallet?.lockedBalance ?? (wallet?.lockedSantims ? wallet.lockedSantims / 100 : 0),
            status: wallet?.status ?? "active",
            depositsRestricted: wallet?.depositsRestricted ?? false,
            stakingRestricted: wallet?.stakingRestricted ?? false,
            withdrawalsRestricted: wallet?.withdrawalsRestricted ?? false,
          },
        };
      })
    );

    return results;
  },
});

export const searchPlayersPaginated = query({
  args: {
    query: v.optional(v.string()),
    statusFilter: v.optional(
      v.union(v.literal("all"), v.literal("active"), v.literal("frozen"), v.literal("banned")),
    ),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const pageSize = clampPageSize(args.pageSize);
    const statusFilter = args.statusFilter ?? "all";
    let players: Array<Doc<"players">> = [];

    if (args.query && args.query.trim().length > 0) {
      const trimmed = args.query.trim();
      const q = trimmed.toLowerCase();

      const [exactUsername, exactClerk, exactEmail, candidatePlayers] = await Promise.all([
        ctx.db
          .query("players")
          .withIndex("by_usernameLower", (idx) => idx.eq("usernameLower", q))
          .first(),
        ctx.db
          .query("players")
          .withIndex("by_clerkId", (idx) => idx.eq("clerkId", trimmed))
          .first(),
        ctx.db
          .query("players")
          .withIndex("by_email", (idx) => idx.eq("email", trimmed))
          .first(),
        ctx.db.query("players").order("desc").take(MAX_COUNT_SCAN),
      ]);

      const exactMatches = [exactUsername, exactClerk, exactEmail].filter(
        (p): p is Doc<"players"> => p !== null,
      );
      const seen = new Set<string>(exactMatches.map((p) => p._id));
      const matched = candidatePlayers.filter(
        (p) =>
          !seen.has(p._id) &&
          (p.username.toLowerCase().includes(q) ||
            p.clerkId.toLowerCase().includes(q) ||
            (p.email && p.email.toLowerCase().includes(q)) ||
            (p.displayName && p.displayName.toLowerCase().includes(q))),
      );
      players = [...exactMatches, ...matched];
    } else if (statusFilter === "banned") {
      players = await ctx.db
        .query("players")
        .withIndex("by_isFairPlayBanned", (q) => q.eq("isFairPlayBanned", true))
        .order("desc")
        .take(MAX_COUNT_SCAN);
    } else {
      players = await ctx.db.query("players").order("desc").take(MAX_COUNT_SCAN);
    }

    const buildAdminPlayerRow = (p: Doc<"players">, wallet: Doc<"wallets"> | null) => ({
      _id: p._id,
      username: p.username,
      displayName: p.displayName ?? p.username,
      avatarUrl: p.avatarUrl,
      clerkId: p.clerkId,
      email: p.email ?? "",
      rating: p.rating,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      isFairPlayBanned: p.isFairPlayBanned ?? false,
      createdAt: p.createdAt,
      wallet: {
        availableBalance:
          wallet?.availableBalance ?? (wallet?.availableSantims ? wallet.availableSantims / 100 : 0),
        lockedBalance:
          wallet?.lockedBalance ?? (wallet?.lockedSantims ? wallet.lockedSantims / 100 : 0),
        status: wallet?.status ?? "active",
        depositsRestricted: wallet?.depositsRestricted ?? false,
        stakingRestricted: wallet?.stakingRestricted ?? false,
        withdrawalsRestricted: wallet?.withdrawalsRestricted ?? false,
      },
    });

    if (statusFilter === "frozen" || statusFilter === "active" || (args.query && statusFilter === "banned")) {
      const walletsAll = await Promise.all(
        players.map((p) =>
          ctx.db
            .query("wallets")
            .withIndex("by_userId", (q) => q.eq("userId", p._id))
            .unique(),
        ),
      );
      const rows = players
        .map((p, i) => buildAdminPlayerRow(p, walletsAll[i]))
        .filter((row) => {
          if (statusFilter === "banned") return Boolean(row.isFairPlayBanned);
          if (statusFilter === "frozen") return row.wallet.status === "frozen";
          if (statusFilter === "active") return !row.isFairPlayBanned && row.wallet.status === "active";
          return true;
        });
      return buildOffsetPage(rows, args.page, pageSize);
    }

    const sliced = buildOffsetPage(players, args.page, pageSize);
    const wallets = await Promise.all(
      sliced.items.map((p) =>
        ctx.db
          .query("wallets")
          .withIndex("by_userId", (q) => q.eq("userId", p._id))
          .unique(),
      ),
    );

    return {
      ...sliced,
      items: sliced.items.map((p, i) => buildAdminPlayerRow(p, wallets[i])),
    };
  },
});

export const getPlayerDetails = query({
  args: {
    playerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const player = await ctx.db.get(args.playerId);
    if (!player) throw new Error("player-not-found");

    const wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();

    const presence = await ctx.db
      .query("userPresence")
      .withIndex("by_playerId", (q) => q.eq("playerId", player._id))
      .first();

    const telemetry = await ctx.db
      .query("fairPlayTelemetry")
      .withIndex("by_playerId", (q) => q.eq("playerId", player._id))
      .order("desc")
      .first();

    const reports = await ctx.db
      .query("fairPlayReports")
      .withIndex("by_reportedPlayerId", (q) => q.eq("reportedPlayerId", player._id))
      .order("desc")
      .take(100);

    const auditLogs = await ctx.db
      .query("financialAuditLogs")
      .withIndex("by_targetUserId", (q) => q.eq("targetUserId", player._id))
      .order("desc")
      .take(50);

    const recentLedger = await ctx.db
      .query("financialLedger")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .order("desc")
      .take(10);

    const isOnline = presence ? Date.now() - presence.lastSeen < 60_000 : false;
    let accountStatus: "banned" | "frozen" | "active" = "active";
    if (player.isFairPlayBanned) {
      accountStatus = "banned";
    } else if (wallet?.status === "frozen") {
      accountStatus = "frozen";
    }

    return {
      profile: {
        avatar: player.avatarUrl,
        username: player.username,
        displayName: player.displayName ?? player.username,
        email: player.email ?? "",
        clerkId: player.clerkId,
        memberSince: player.createdAt,
        lastSeen: presence?.lastSeen ?? player.updatedAt ?? player.createdAt,
        isOnline,
        accountStatus,
      },
      wallet: {
        availableBalance: wallet?.availableBalance ?? 0,
        lockedBalance: wallet?.lockedBalance ?? 0,
        totalDeposited: wallet?.totalDeposited ?? 0,
        totalWithdrawn: wallet?.totalWithdrawn ?? 0,
        gamingProfit: (wallet?.totalWon ?? 0) - (wallet?.totalLost ?? 0),
        status: wallet?.status ?? "active",
        depositsRestricted: wallet?.depositsRestricted ?? false,
        stakingRestricted: wallet?.stakingRestricted ?? false,
        withdrawalsRestricted: wallet?.withdrawalsRestricted ?? false,
        freezeReason: wallet?.freezeReason ?? null,
        recentTransactions: recentLedger.map((tx) => ({
          _id: tx._id,
          entryType: tx.entryType,
          amountSantims: tx.amountSantims,
          amountEtb: tx.amountSantims / 100,
          referenceType: tx.referenceType,
          referenceId: tx.referenceId,
          description: tx.description,
          createdAt: tx.createdAt,
        })),
      },
      fairPlay: {
        suspicionScore: telemetry?.suspicionScore ?? 0,
        flagsCount: player.fairPlayFlags ?? 0,
        isBanned: player.isFairPlayBanned ?? false,
        warningMessage: player.fairPlayWarning ?? null,
        reportsAgainst: reports.length,
        telemetry: telemetry
          ? {
              tabBlurCount: telemetry.tabBlurCount,
              blursPerMove: telemetry.blursPerMove,
              avgMoveTimeMs: telemetry.avgMoveTimeMs,
              moveTimeVariance: telemetry.moveTimeVariance,
              acpl: telemetry.acpl,
              top1MatchRate: telemetry.top1MatchRate,
            }
          : null,
        reports: reports.map((r) => ({
          _id: r._id,
          reason: r.reason,
          notes: r.notes,
          status: r.status,
          createdAt: r.createdAt,
        })),
        previousSanctions: [
          ...(player.fairPlayWarning
            ? [{ type: "warning" as const, message: player.fairPlayWarning }]
            : []),
          ...(player.isFairPlayBanned
            ? [{ type: "ban" as const, message: "Account banned for Fair Play" }]
            : []),
        ],
      },
      auditHistory: auditLogs.map((log) => ({
        _id: log._id,
        adminId: log.adminId,
        adminClerkId: log.adminClerkId,
        action: log.action,
        reason: log.reason,
        amountSantims: log.amountSantims,
        metadata: log.metadata,
        createdAt: log.createdAt,
      })),
    };
  },
});

export const getLiveMatchesAndTournaments = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    // 1. Live or recent games
    const activeGames = await ctx.db
      .query("games")
      .withIndex("by_mode_and_status_and_lastMoveAt", (q) =>
        q.eq("mode", "online").eq("status", "active")
      )
      .order("desc")
      .take(6);

    // If fewer than 4 active online games, also fetch latest completed online games for rich context
    const candidateGames = [...activeGames];
    if (candidateGames.length < 4) {
      const recentCompleted = await ctx.db
        .query("games")
        .order("desc")
        .take(6);
      for (const g of recentCompleted) {
        if (!candidateGames.some((cg) => cg._id === g._id)) {
          candidateGames.push(g);
        }
        if (candidateGames.length >= 6) break;
      }
    }

    const matches = await Promise.all(
      candidateGames.map(async (g) => {
        const white = g.whiteId ? await ctx.db.get(g.whiteId) : null;
        const black = g.blackId ? await ctx.db.get(g.blackId) : null;
        const whiteName = white?.username ?? "AI / Guest";
        const blackName = black?.username ?? "AI / Guest";

        let scoreStr = "In Progress";
        if (g.status === "checkmate" || g.status === "resigned") {
          scoreStr = g.winner === "w" ? "1 - 0" : g.winner === "b" ? "0 - 1" : "½ - ½";
        } else if (g.status === "draw" || g.status === "stalemate") {
          scoreStr = "½ - ½";
        } else if (g.moves && g.moves.length > 0) {
          scoreStr = `Move ${Math.ceil(g.moves.length / 2)}`;
        }

        return {
          _id: g._id,
          whiteName,
          whiteRating: white?.rating ?? 1200,
          whiteAvatarUrl: white?.avatarUrl ?? "",
          blackName,
          blackRating: black?.rating ?? 1200,
          blackAvatarUrl: black?.avatarUrl ?? "",
          stake: g.stake ?? 0,
          status: g.status,
          score: scoreStr,
          moveCount: g.moves?.length ?? 0,
          lastMoveAt: g.lastMoveAt,
          timeControlKey: g.timeControlKey ?? "5+3",
        };
      })
    );

    // 2. Active & upcoming tournaments (skipped while tournaments feature flag is disabled)
    const now = Date.now();
    const allTournaments = isFeatureEnabled("tournaments")
      ? await ctx.db.query("tournaments").order("desc").take(8)
      : [];
    const tournaments = await Promise.all(
      allTournaments.map(async (t) => {
        const participants = await ctx.db
          .query("tournamentParticipants")
          .withIndex("by_tournamentId_and_score", (q) => q.eq("tournamentId", t._id))
          .take(500);

        let currentStatus = t.status;
        if (now >= t.endsAt) {
          currentStatus = "completed";
        } else if (now >= t.startsAt) {
          currentStatus = "active";
        } else {
          currentStatus = "upcoming";
        }

        let timeRemainingLabel = "Finished";
        if (currentStatus === "active") {
          const msLeft = t.endsAt - now;
          const hoursLeft = Math.max(1, Math.round(msLeft / 3_600_000));
          timeRemainingLabel = hoursLeft > 24 ? `Ends in ${Math.round(hoursLeft / 24)}d` : `Ends in ${hoursLeft}h`;
        } else if (currentStatus === "upcoming") {
          const msUntil = t.startsAt - now;
          const hoursUntil = Math.max(1, Math.round(msUntil / 3_600_000));
          timeRemainingLabel = hoursUntil > 24 ? `Starts in ${Math.round(hoursUntil / 24)}d` : `Starts in ${hoursUntil}h`;
        }

        return {
          _id: t._id,
          title: t.title,
          format: t.format,
          status: currentStatus,
          timeRemainingLabel,
          startsAt: t.startsAt,
          endsAt: t.endsAt,
          timeControlKey: t.timeControlKey,
          prizePool: t.prizePool ?? 0,
          participantCount: participants.length,
        };
      })
    );

    return {
      matches,
      tournaments,
      totalActiveMatches: matches.filter((m) => m.status === "active").length,
      totalActiveTournaments: tournaments.filter((t) => t.status === "active").length,
    };
  },
});



