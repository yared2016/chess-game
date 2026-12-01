// convex/withdrawals.ts
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePlayer, requireAdmin, optionalPlayer } from "./lib/auth";
import { MIN_WITHDRAWAL } from "./lib/constants";
import { vPayoutMethod, vWithdrawalStatus } from "./lib/validators";
import { createNotification } from "./notifications";
import { postLedgerEntry } from "./ledger";
import { checkWithdrawalEligibility } from "./financial/eligibility";
import { buildCursorPage, buildOffsetPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";

export const request = mutation({
  args: {
    amount: v.number(),
    payoutMethod: vPayoutMethod,
    payoutAccount: v.string(),
    accountHolderName: v.optional(v.string()),
    isAccountClosure: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);

    if (args.payoutMethod === "cbe_birr") {
      throw new Error("ERR_OD04_CBE_BIRR_DISABLED");
    }

    if (!Number.isFinite(args.amount) || args.amount <= 0) {
      throw new Error("invalid-withdrawal-amount");
    }

    const amountSantims = Math.round(args.amount * 100);
    if (amountSantims <= 0) {
      throw new Error("invalid-withdrawal-amount");
    }

    const cleanAccount = args.payoutAccount.trim();
    if (!cleanAccount) {
      throw new Error("payout-account-required");
    }

    // Policy B: First withdrawal requires at least 3 completed chess matches
    const eligibility = await checkWithdrawalEligibility(ctx, player._id);
    if (!eligibility.isEligible) {
      throw new Error(
        `ERR_WITHDRAWAL_FIRST_TIME_ELIGIBILITY: ${eligibility.reason ?? "First withdrawal requires at least 3 completed chess matches."}`
      );
    }

    let wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();

    if (!wallet) {
      const now = Date.now();
      const walletId = await ctx.db.insert("wallets", {
        userId: player._id,
        availableBalance: 0,
        lockedBalance: 0,
        availableSantims: 0,
        lockedSantims: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalWon: 0,
        totalLost: 0,
        createdAt: now,
        updatedAt: now,
      });
      wallet = await ctx.db.get(walletId);
    }

    if (!wallet) throw new Error("wallet-not-found");
    if (wallet.status === "frozen") {
      throw new Error("wallet-is-frozen");
    }
    if (wallet.withdrawalsRestricted) {
      throw new Error("withdrawals-restricted");
    }

    const now = Date.now();
    const currentAvailSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const currentLockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);

    // Policy A: Minimum 100 ETB ordinary withdrawal, with exception for low-balance full closure
    if (args.isAccountClosure) {
      if (currentLockedSantims > 0) {
        throw new Error("ERR_ACCOUNT_CLOSURE_LOCKED_FUNDS");
      }
      if (currentAvailSantims <= 0 || amountSantims !== currentAvailSantims) {
        throw new Error("ERR_ACCOUNT_CLOSURE_FULL_BALANCE");
      }
      if (args.amount < MIN_WITHDRAWAL && currentAvailSantims >= MIN_WITHDRAWAL * 100) {
        throw new Error(
          `ERR_ACCOUNT_CLOSURE_RESTRICTION: Account closure exception applies only when total balance is below 100.00 ETB.`
        );
      }
    } else if (args.amount < MIN_WITHDRAWAL) {
      throw new Error(`Minimum withdrawal is ${MIN_WITHDRAWAL} ETB`);
    }

    if (currentAvailSantims < amountSantims) {
      throw new Error(
        `Insufficient balance. Available: ${currentAvailSantims / 100} ETB, Requested: ${args.amount} ETB`,
      );
    }

    const newAvailSantims = currentAvailSantims - amountSantims;
    const newLockedSantims = currentLockedSantims + amountSantims;
    const newAvailBalance = newAvailSantims / 100;
    const newLockedBalance = newLockedSantims / 100;

    // Place requested amount on hold atomically
    await ctx.db.patch(wallet._id, {
      availableBalance: newAvailBalance,
      lockedBalance: newLockedBalance,
      availableSantims: newAvailSantims,
      lockedSantims: newLockedSantims,
      ...(args.isAccountClosure
        ? { stakingRestricted: true, depositsRestricted: true }
        : {}),
      updatedAt: now,
    });

    const withdrawalId = await ctx.db.insert("withdrawals", {
      userId: player._id,
      walletId: wallet._id,
      amount: args.amount,
      payoutMethod: args.payoutMethod,
      payoutAccount: cleanAccount,
      accountHolderName: args.accountHolderName?.trim() || undefined,
      status: "pending",
      createdAt: now,
    });

    // Record hold reservation in ledger
    await postLedgerEntry(ctx, {
      userId: player._id,
      walletId: wallet._id,
      entryType: "withdrawal_reserve",
      amountSantims: amountSantims,
      balanceAfterSantims: newAvailSantims,
      lockedAfterSantims: newLockedSantims,
      referenceType: "withdrawal",
      referenceId: withdrawalId,
      idempotencyKey: `withdrawal_reserve_${withdrawalId}`,
      description: `Manual withdrawal hold placed (${args.payoutMethod.toUpperCase()} - ${cleanAccount})`,
      now,
    });

    await createNotification(ctx, {
      userId: player._id,
      type: "withdrawal_submitted",
      title: "Withdrawal Requested",
      message: `Your withdrawal request for ${args.amount} ETB via ${args.payoutMethod.toUpperCase()} (${cleanAccount}) has been submitted and is pending processing.`,
      link: `/wallet?tab=history&txId=${withdrawalId}`,
    });

    return { withdrawalId };
  },
});

export const complete = mutation({
  args: {
    withdrawalId: v.id("withdrawals"),
    transferReference: v.string(),
    verificationNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const withdrawal = await ctx.db.get(args.withdrawalId);
    if (!withdrawal) throw new Error("withdrawal-not-found");
    if (withdrawal.status !== "pending") throw new Error("withdrawal-not-pending");

    const transferRef = args.transferReference.trim();
    if (!transferRef) {
      throw new Error("transfer-reference-required");
    }

    const wallet = await ctx.db.get(withdrawal.walletId);
    if (!wallet) throw new Error("wallet-not-found");

    const now = Date.now();
    const amountSantims = Math.round(withdrawal.amount * 100);
    const currentLockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);
    const newLockedBalance = Math.max(0, (wallet.lockedBalance ?? 0) - withdrawal.amount);
    const newLockedSantims = Math.max(0, currentLockedSantims - amountSantims);
    const currentAvailSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);

    // Atomically debit locked hold balance and increment totalWithdrawn
    await ctx.db.patch(wallet._id, {
      lockedBalance: newLockedBalance,
      lockedSantims: newLockedSantims,
      totalWithdrawn: (wallet.totalWithdrawn ?? 0) + withdrawal.amount,
      updatedAt: now,
    });

    // Mark withdrawal completed with payout reference
    await ctx.db.patch(withdrawal._id, {
      status: "completed",
      transferReference: transferRef,
      verificationNote: args.verificationNote?.trim() || undefined,
      reviewedBy: admin._id,
      reviewedByClerkId: admin.clerkId,
      completedAt: now,
    });

    // Immutable ledger posting
    await postLedgerEntry(ctx, {
      userId: withdrawal.userId,
      walletId: wallet._id,
      entryType: "withdrawal_complete",
      amountSantims: amountSantims,
      balanceAfterSantims: currentAvailSantims,
      lockedAfterSantims: newLockedSantims,
      referenceType: "withdrawal",
      referenceId: withdrawal._id,
      idempotencyKey: `withdrawal_complete_${withdrawal._id}`,
      description: `Manual withdrawal payout executed (Ref: ${transferRef})`,
      metadata: JSON.stringify({
        adminId: admin._id,
        adminClerkId: admin.clerkId,
        transferReference: transferRef,
        verificationNote: args.verificationNote,
      }),
      now,
    });

    await createNotification(ctx, {
      userId: withdrawal.userId,
      type: "withdrawal_completed",
      title: "Withdrawal Sent! 💸",
      message: `Your withdrawal of ${withdrawal.amount} ETB to ${withdrawal.payoutMethod.toUpperCase()} (${withdrawal.payoutAccount}) has been completed. Ref: ${transferRef}.`,
      link: `/wallet?tab=history&txId=${withdrawal._id}`,
    });

    return { success: true, withdrawalId: withdrawal._id };
  },
});

export const reject = mutation({
  args: {
    withdrawalId: v.id("withdrawals"),
    reason: v.string(),
    verificationNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const withdrawal = await ctx.db.get(args.withdrawalId);
    if (!withdrawal) throw new Error("withdrawal-not-found");
    if (withdrawal.status !== "pending") throw new Error("withdrawal-not-pending");

    const reason = args.reason.trim();
    if (!reason) {
      throw new Error("reason-required");
    }

    const wallet = await ctx.db.get(withdrawal.walletId);
    if (!wallet) throw new Error("wallet-not-found");

    const now = Date.now();
    const amountSantims = Math.round(withdrawal.amount * 100);
    const currentAvailSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const currentLockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);

    const newAvailBalance = wallet.availableBalance + withdrawal.amount;
    const newLockedBalance = Math.max(0, (wallet.lockedBalance ?? 0) - withdrawal.amount);
    const newAvailSantims = currentAvailSantims + amountSantims;
    const newLockedSantims = Math.max(0, currentLockedSantims - amountSantims);

    // Atomically release hold back to available balance
    await ctx.db.patch(wallet._id, {
      availableBalance: newAvailBalance,
      lockedBalance: newLockedBalance,
      availableSantims: newAvailSantims,
      lockedSantims: newLockedSantims,
      updatedAt: now,
    });

    await ctx.db.patch(withdrawal._id, {
      status: "rejected",
      rejectionReason: reason,
      verificationNote: args.verificationNote?.trim() || undefined,
      reviewedBy: admin._id,
      reviewedByClerkId: admin.clerkId,
      completedAt: now,
    });

    // Immutable ledger reversal entry
    await postLedgerEntry(ctx, {
      userId: withdrawal.userId,
      walletId: wallet._id,
      entryType: "withdrawal_reversal",
      amountSantims: amountSantims,
      balanceAfterSantims: newAvailSantims,
      lockedAfterSantims: newLockedSantims,
      referenceType: "withdrawal",
      referenceId: withdrawal._id,
      idempotencyKey: `withdrawal_reversal_${withdrawal._id}`,
      description: `Withdrawal hold released: ${reason}`,
      metadata: JSON.stringify({
        adminId: admin._id,
        adminClerkId: admin.clerkId,
        reason,
        verificationNote: args.verificationNote,
      }),
      now,
    });

    await createNotification(ctx, {
      userId: withdrawal.userId,
      type: "withdrawal_rejected",
      title: "Withdrawal Rejected & Refunded",
      message: `Your withdrawal of ${withdrawal.amount} ETB was rejected and refunded to your available balance. Reason: ${reason}`,
      link: `/wallet?tab=history&txId=${withdrawal._id}`,
    });

    return { success: true, withdrawalId: withdrawal._id };
  },
});

export const myWithdrawals = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    return await ctx.db
      .query("withdrawals")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .order("desc")
      .take(50);
  },
});

export const pendingWithdrawals = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const withdrawals = await ctx.db
      .query("withdrawals")
      .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
      .order("asc")
      .take(100);

    const playerIds = Array.from(new Set(withdrawals.map((w) => w.userId)));
    const playerDocs = await Promise.all(playerIds.map((id) => ctx.db.get(id)));
    const playerMap = new Map(playerIds.map((id, i) => [id, playerDocs[i]]));

    return withdrawals.map((w) => {
      const player = playerMap.get(w.userId);
      return {
        ...w,
        username: player?.username ?? "Unknown",
        userEmail: player?.email,
      };
    });
  },
});

export const listAdminWithdrawals = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("pending"),
        v.literal("completed"),
        v.literal("rejected"),
      ),
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 100;

    const filtered =
      args.status && args.status !== "all"
        ? await ctx.db
            .query("withdrawals")
            .withIndex("by_status_and_createdAt", (q) =>
              q.eq("status", args.status as "pending" | "completed" | "rejected"),
            )
            .order("desc")
            .take(limit)
        : await ctx.db
            .query("withdrawals")
            .withIndex("by_createdAt")
            .order("desc")
            .take(limit);

    const playerIds = Array.from(new Set(filtered.map((w) => w.userId)));
    const reviewerClerkIds = Array.from(
      new Set(filtered.map((w) => w.reviewedByClerkId).filter((id): id is string => Boolean(id))),
    );
    const reviewerPlayerIds = Array.from(
      new Set(filtered.map((w) => w.reviewedBy).filter((id): id is NonNullable<typeof id> => Boolean(id))),
    );

    const [playerDocs, staffDocs, reviewerDocs] = await Promise.all([
      Promise.all(playerIds.map((id) => ctx.db.get(id))),
      Promise.all(
        reviewerClerkIds.map((clerkId) =>
          ctx.db
            .query("staffAccounts")
            .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
            .first(),
        ),
      ),
      Promise.all(reviewerPlayerIds.map((id) => ctx.db.get(id))),
    ]);

    const playerMap = new Map(playerIds.map((id, i) => [id, playerDocs[i]]));
    const staffMap = new Map(reviewerClerkIds.map((id, i) => [id, staffDocs[i]]));
    const reviewerMap = new Map(reviewerPlayerIds.map((id, i) => [id, reviewerDocs[i]]));

    return filtered.map((w) => {
      const player = playerMap.get(w.userId);
      const staffName = w.reviewedByClerkId
        ? staffMap.get(w.reviewedByClerkId)?.displayName
        : undefined;
      const reviewerName =
        staffName ?? (w.reviewedBy ? reviewerMap.get(w.reviewedBy)?.username : undefined);

      return {
        ...w,
        username: player?.username ?? "Unknown",
        userEmail: player?.email,
        userClerkId: player?.clerkId,
        reviewerName,
      };
    });
  },
});

export const myWithdrawalsPaginated = query({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pageSize = clampPageSize(args.pageSize);
    const player = await optionalPlayer(ctx);
    if (!player) {
      return buildCursorPage({
        items: [],
        page: 1,
        pageSize,
        totalCount: 0,
        continueCursor: null,
        isDone: true,
      });
    }

    const [pageResult, totalRows] = await Promise.all([
      ctx.db
        .query("withdrawals")
        .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
        .order("desc")
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
      ctx.db
        .query("withdrawals")
        .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
        .take(MAX_COUNT_SCAN),
    ]);

    return buildCursorPage({
      items: pageResult.page,
      page: args.page,
      pageSize,
      totalCount: totalRows.length,
      continueCursor: pageResult.isDone ? null : pageResult.continueCursor,
      isDone: pageResult.isDone,
    });
  },
});

export const listAdminWithdrawalsPaginated = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("pending"),
        v.literal("completed"),
        v.literal("rejected"),
      ),
    ),
    search: v.optional(v.string()),
    cursor: v.optional(v.union(v.string(), v.null())),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const pageSize = clampPageSize(args.pageSize);
    const status = args.status ?? "all";
    const hasSearch = Boolean(args.search && args.search.trim().length > 0);

    const enrichAdminWithdrawals = async (rows: Array<Awaited<ReturnType<typeof ctx.db.get<"withdrawals">>> & {}>) => {
      const playerIds = Array.from(new Set(rows.map((w) => w.userId)));
      const reviewerClerkIds = Array.from(
        new Set(rows.map((w) => w.reviewedByClerkId).filter((id): id is string => Boolean(id))),
      );
      const reviewerPlayerIds = Array.from(
        new Set(rows.map((w) => w.reviewedBy).filter((id): id is NonNullable<typeof id> => Boolean(id))),
      );

      const [playerDocs, staffDocs, reviewerDocs] = await Promise.all([
        Promise.all(playerIds.map((id) => ctx.db.get(id))),
        Promise.all(
          reviewerClerkIds.map((clerkId) =>
            ctx.db
              .query("staffAccounts")
              .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
              .first(),
          ),
        ),
        Promise.all(reviewerPlayerIds.map((id) => ctx.db.get(id))),
      ]);

      const playerMap = new Map(playerIds.map((id, i) => [id, playerDocs[i]]));
      const staffMap = new Map(reviewerClerkIds.map((id, i) => [id, staffDocs[i]]));
      const reviewerMap = new Map(reviewerPlayerIds.map((id, i) => [id, reviewerDocs[i]]));

      return rows.map((w) => {
        const player = playerMap.get(w.userId);
        const staffName = w.reviewedByClerkId
          ? staffMap.get(w.reviewedByClerkId)?.displayName
          : undefined;
        const reviewerName =
          staffName ?? (w.reviewedBy ? reviewerMap.get(w.reviewedBy)?.username : undefined);

        return {
          ...w,
          username: player?.username ?? "Unknown",
          userEmail: player?.email,
          userClerkId: player?.clerkId,
          reviewerName,
        };
      });
    };

    if (!hasSearch) {
      const [pageResult, totalRows] =
        status === "all"
          ? await Promise.all([
              ctx.db
                .query("withdrawals")
                .withIndex("by_createdAt")
                .order("desc")
                .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
              ctx.db.query("withdrawals").withIndex("by_createdAt").take(MAX_COUNT_SCAN),
            ])
          : await Promise.all([
              ctx.db
                .query("withdrawals")
                .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
                .order("desc")
                .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
              ctx.db
                .query("withdrawals")
                .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
                .take(MAX_COUNT_SCAN),
            ]);

      return buildCursorPage({
        items: await enrichAdminWithdrawals(pageResult.page),
        page: args.page,
        pageSize,
        totalCount: totalRows.length,
        continueCursor: pageResult.isDone ? null : pageResult.continueCursor,
        isDone: pageResult.isDone,
      });
    }

    const raw =
      status === "all"
        ? await ctx.db.query("withdrawals").withIndex("by_createdAt").order("desc").take(MAX_COUNT_SCAN)
        : await ctx.db
            .query("withdrawals")
            .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
            .order("desc")
            .take(MAX_COUNT_SCAN);

    const enrichedAll = await enrichAdminWithdrawals(raw);
    const q = args.search!.toLowerCase().trim();
    const matched = enrichedAll.filter(
      (w) =>
        w.username.toLowerCase().includes(q) ||
        w.payoutAccount.toLowerCase().includes(q) ||
        (w.transferReference && w.transferReference.toLowerCase().includes(q)),
    );
    return buildOffsetPage(matched, args.page, pageSize);
  },
});
