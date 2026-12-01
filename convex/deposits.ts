// convex/deposits.ts
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  requirePlayer,
  requireAdmin,
  optionalPlayer,
  assertValidServerSecret,
} from "./lib/auth";
import { MIN_DEPOSIT } from "./lib/constants";
import { vPayoutMethod, vVerificationMethod } from "./lib/validators";
import { createNotification } from "./notifications";
import { postLedgerEntry } from "./ledger";
import { buildCursorPage, buildOffsetPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";
import { withRateLimit } from "./rateLimit";

const DEPOSIT_CODE_PREFIX = "ABAY";
const DEPOSIT_CODE_LENGTH = 6;

function generateCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < DEPOSIT_CODE_LENGTH; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${DEPOSIT_CODE_PREFIX}-${result}`;
}

export const create = mutation({
  args: {
    amount: v.number(),
    paymentMethod: v.optional(vPayoutMethod),
    transactionReference: v.optional(v.string()),
    senderInfo: v.optional(v.string()),
    screenshotId: v.optional(v.id("_storage")),
    verificationMethod: v.optional(vVerificationMethod),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);

    if (!Number.isFinite(args.amount) || args.amount < MIN_DEPOSIT) {
      throw new Error(`Minimum deposit is ${MIN_DEPOSIT} ETB`);
    }

    const method = args.paymentMethod ?? "telebirr";

    const existingWallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();
    if (existingWallet?.status === "frozen") {
      throw new Error("wallet-frozen");
    }
    if (existingWallet?.depositsRestricted) {
      throw new Error("deposits-restricted");
    }

    const cleanRef = args.transactionReference?.trim();
    if (cleanRef) {
      const refMatches = await ctx.db
        .query("deposits")
        .withIndex("by_transactionReference", (q) => q.eq("transactionReference", cleanRef))
        .collect();
      const duplicate =
        refMatches.find((d) => d.status === "approved" || d.status === "credited") ??
        refMatches.find((d) => d.status === "pending" || d.status === "pending_review") ??
        null;

      if (duplicate) {
        if (duplicate.status === "approved" || duplicate.status === "credited") {
          throw new Error("duplicate-reference");
        }
        if (duplicate.userId !== player._id) {
          throw new Error("duplicate-reference");
        }
        // Same user updating or retrying their pending deposit:
        // Safely update the pending record without duplicate crashes
        await ctx.db.patch(duplicate._id, {
          amount: args.amount,
          paymentMethod: method,
          senderInfo: args.senderInfo?.trim() || duplicate.senderInfo,
          screenshotId: args.screenshotId ?? duplicate.screenshotId,
          verificationMethod: args.verificationMethod ?? duplicate.verificationMethod,
        });
        return { code: duplicate.code, depositId: duplicate._id };
      }
    }

    let wallet = existingWallet;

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

    let code = "";
    let isUnique = false;
    for (let i = 0; i < 20; i++) {
      code = generateCode();
      const existing = await ctx.db
        .query("deposits")
        .withIndex("by_code", (q) => q.eq("code", code))
        .first();
      if (!existing) {
        isUnique = true;
        break;
      }
    }

    if (!isUnique) throw new Error("deposit-code-failed");

    const depositId = await ctx.db.insert("deposits", {
      userId: player._id,
      walletId: wallet!._id,
      amount: args.amount,
      code,
      paymentMethod: method,
      transactionReference: cleanRef || undefined,
      senderInfo: args.senderInfo?.trim() || undefined,
      screenshotId: args.screenshotId,
      status: "pending_review",
      verificationMethod: args.verificationMethod ?? (args.screenshotId ? "manual" : "verify_et"),
      createdAt: Date.now(),
    });

    await createNotification(ctx, {
      userId: player._id,
      type: "deposit_submitted",
      title: "Deposit Submitted",
      message: `Your deposit request for ${args.amount} ETB (Ref: ${code}) has been received and is pending verification.`,
      link: `/wallet?tab=history&txId=${depositId}`,
    });

    return { code, depositId };
  },
});

export const uploadScreenshot = mutation({
  args: {
    depositId: v.id("deposits"),
    storageId: v.optional(v.id("_storage")),
    senderInfo: v.optional(v.string()),
    transactionReference: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) throw new Error("deposit-not-found");
    if (deposit.userId !== player._id) throw new Error("unauthorized-deposit");
    if (deposit.status !== "pending" && deposit.status !== "pending_review") {
      throw new Error("deposit-not-pending");
    }

    const patchData: Partial<Doc<"deposits">> = {};
    if (args.storageId) patchData.screenshotId = args.storageId;
    if (args.senderInfo !== undefined) {
      patchData.senderInfo = args.senderInfo.trim() || undefined;
    }
    if (args.transactionReference !== undefined) {
      const cleanRef = args.transactionReference.trim();
      if (
        deposit.verificationMethod === "verify_et" &&
        deposit.transactionReference &&
        cleanRef !== deposit.transactionReference
      ) {
        throw new Error("cannot-modify-verify-et-reference");
      }
      if (cleanRef && cleanRef !== deposit.transactionReference) {
        const refMatches = await ctx.db
          .query("deposits")
          .withIndex("by_transactionReference", (q) => q.eq("transactionReference", cleanRef))
          .collect();
        const used = refMatches.find(
          (d) =>
            d._id !== deposit._id &&
            (d.status === "approved" ||
              d.status === "credited" ||
              d.status === "pending" ||
              d.status === "pending_review"),
        );
        if (used) {
          throw new Error("duplicate-reference");
        }
      }
      patchData.transactionReference = cleanRef || undefined;
    }

    if (Object.keys(patchData).length > 0) {
      await ctx.db.patch(args.depositId, patchData);
    }
  },
});

export const approve = mutation({
  args: {
    depositId: v.id("deposits"),
    verificationNote: v.optional(v.string()),
    transactionReference: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) throw new Error("deposit-not-found");
    if (deposit.status !== "pending" && deposit.status !== "pending_review") {
      throw new Error("deposit-not-pending");
    }

    const wallet = await ctx.db.get(deposit.walletId);
    if (!wallet) throw new Error("wallet-not-found");

    const now = Date.now();
    const depositSantims = Math.round(deposit.amount * 100);
    const currentSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const newSantims = currentSantims + depositSantims;
    const lockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);

    // Atomic ledger entry for auditability & idempotency
    await postLedgerEntry(ctx, {
      userId: deposit.userId,
      walletId: wallet._id,
      entryType: "deposit_credit",
      amountSantims: depositSantims,
      balanceAfterSantims: newSantims,
      lockedAfterSantims: lockedSantims,
      referenceType: "deposit",
      referenceId: deposit._id,
      idempotencyKey: `deposit_credit_${deposit._id}`,
      description: `Manual deposit verified & credited (${deposit.paymentMethod ?? "telebirr"})`,
      metadata: JSON.stringify({
        adminId: admin._id,
        adminClerkId: admin.clerkId,
        code: deposit.code,
        transactionReference: args.transactionReference || deposit.transactionReference,
        verificationNote: args.verificationNote,
      }),
      now,
    });

    // Update deposit status atomically
    await ctx.db.patch(deposit._id, {
      status: "approved",
      reviewedBy: admin._id,
      reviewedByClerkId: admin.clerkId,
      reviewedAt: now,
      verificationNote: args.verificationNote?.trim() || deposit.verificationNote,
      transactionReference:
        args.transactionReference?.trim() || deposit.transactionReference,
    });

    // Update wallet available balance exactly by deposit amount
    await ctx.db.patch(wallet._id, {
      availableBalance: wallet.availableBalance + deposit.amount,
      availableSantims: newSantims,
      totalDeposited: (wallet.totalDeposited ?? 0) + deposit.amount,
      updatedAt: now,
    });

    await createNotification(ctx, {
      userId: deposit.userId,
      type: "deposit_approved",
      title: "Deposit Approved! 🎉",
      message: `Your deposit of ${deposit.amount} ETB has been verified and credited to your available balance.`,
      link: `/wallet?tab=history&txId=${deposit._id}`,
    });

    return { success: true, depositId: deposit._id };
  },
});

export const prepareVerifyEtCheck = mutation({
  args: {
    depositId: v.id("deposits"),
  },
  handler: async (ctx, args) => {
    const player = await requirePlayer(ctx);
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) throw new Error("deposit-not-found");
    if (deposit.userId !== player._id) throw new Error("unauthorized-deposit");

    if (deposit.status === "approved" || deposit.status === "credited") {
      return { alreadyCredited: true, amount: deposit.amount };
    }
    if (deposit.status !== "pending" && deposit.status !== "pending_review") {
      throw new Error("deposit-not-pending");
    }

    const wallet = await ctx.db.get(deposit.walletId);
    if (!wallet) throw new Error("wallet-not-found");
    if (wallet.status === "frozen") throw new Error("wallet-frozen");
    if (wallet.depositsRestricted) throw new Error("deposits-restricted");

    await withRateLimit(ctx, player._id, "verify_et", {
      limit: 10,
      windowMs: 60_000,
    });

    return { alreadyCredited: false, amount: deposit.amount };
  },
});

export const autoCreditVerifyEt = mutation({
  args: {
    depositId: v.id("deposits"),
    transactionReference: v.string(),
    verifiedAmount: v.number(),
    provider: v.string(),
    senderName: v.optional(v.string()),
    senderPhone: v.optional(v.string()),
    rawVerifyData: v.optional(v.string()),
    webhookSecret: v.optional(v.string()),
    clerkUserId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertValidServerSecret(args.webhookSecret, [
      "VERIFY_ET_WEBHOOK_SECRET",
      "EVE_SERVER_SECRET",
    ]);

    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) throw new Error("deposit-not-found");

    if (args.clerkUserId) {
      const player = await ctx.db
        .query("players")
        .withIndex("by_clerkId", (q) => q.eq("clerkId", args.clerkUserId!))
        .first();
      if (!player || deposit.userId !== player._id) {
        throw new Error("unauthorized-deposit");
      }
    }

    if (deposit.status === "approved" || deposit.status === "credited") {
      return { success: true, alreadyCredited: true, depositId: deposit._id };
    }

    if (deposit.status !== "pending" && deposit.status !== "pending_review") {
      throw new Error("deposit-not-pending");
    }

    const cleanRef = args.transactionReference.trim();
    if (!cleanRef) throw new Error("duplicate-reference");

    // Check duplicate reference in approved or credited deposits via index
    const refMatches = await ctx.db
      .query("deposits")
      .withIndex("by_transactionReference", (q) => q.eq("transactionReference", cleanRef))
      .collect();
    const duplicate = refMatches.find(
      (d) =>
        d._id !== deposit._id &&
        (d.status === "approved" || d.status === "credited"),
    );

    if (duplicate) {
      throw new Error("duplicate-reference");
    }

    // Strict exact amount check
    if (!Number.isFinite(args.verifiedAmount) || args.verifiedAmount <= 0) {
      throw new Error("deposit-amount-mismatch");
    }
    const expectedSantims = Math.round(deposit.amount * 100);
    const verifiedSantims = Math.round(args.verifiedAmount * 100);
    if (expectedSantims !== verifiedSantims || expectedSantims <= 0) {
      throw new Error("deposit-amount-mismatch");
    }

    const wallet = await ctx.db.get(deposit.walletId);
    if (!wallet) throw new Error("wallet-not-found");
    if (wallet.status === "frozen") throw new Error("wallet-frozen");
    if (wallet.depositsRestricted) throw new Error("deposits-restricted");

    const now = Date.now();
    const currentSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const newSantims = currentSantims + expectedSantims;
    const lockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);

    // Atomic ledger entry
    await postLedgerEntry(ctx, {
      userId: deposit.userId,
      walletId: wallet._id,
      entryType: "deposit_credit",
      amountSantims: expectedSantims,
      balanceAfterSantims: newSantims,
      lockedAfterSantims: lockedSantims,
      referenceType: "deposit",
      referenceId: deposit._id,
      idempotencyKey: `deposit_verify_et_${deposit._id}`,
      description: `Auto-verified via Verify.et (${args.provider})`,
      metadata: JSON.stringify({
        provider: args.provider,
        transactionReference: cleanRef,
        senderName: args.senderName,
        senderPhone: args.senderPhone,
        rawVerifyData: args.rawVerifyData,
        verifiedAt: now,
      }),
      now,
    });

    // Update deposit status
    await ctx.db.patch(deposit._id, {
      status: "approved",
      verificationMethod: "verify_et",
      verifiedBy: "verify_et",
      transactionReference: cleanRef,
      verificationNote: `Auto-verified by Verify.et (${args.provider})`,
      verifyEtData: args.rawVerifyData,
      reviewedAt: now,
    });

    // Credit wallet
    await ctx.db.patch(wallet._id, {
      availableBalance: wallet.availableBalance + deposit.amount,
      availableSantims: newSantims,
      totalDeposited: (wallet.totalDeposited ?? 0) + deposit.amount,
      updatedAt: now,
    });

    await createNotification(ctx, {
      userId: deposit.userId,
      type: "deposit_approved",
      title: "Deposit Auto-Verified! 🎉",
      message: `Your deposit of ${deposit.amount} ETB (${args.provider}) has been verified and instantly credited to your available balance.`,
      link: `/wallet?tab=history&txId=${deposit._id}`,
    });

    return { success: true, depositId: deposit._id, amount: deposit.amount };
  },
});

export const creditVerifyEtWebhook = mutation({
  args: {
    transactionReference: v.string(),
    verifiedAmount: v.number(),
    provider: v.string(),
    senderName: v.optional(v.string()),
    senderPhone: v.optional(v.string()),
    rawVerifyData: v.optional(v.string()),
    webhookSecret: v.string(),
  },
  handler: async (ctx, args) => {
    assertValidServerSecret(args.webhookSecret, [
      "VERIFY_ET_WEBHOOK_SECRET",
      "EVE_SERVER_SECRET",
    ]);

    const cleanRef = args.transactionReference.trim();
    if (!cleanRef) return { success: false, reason: "missing-reference" };

    const refMatches = await ctx.db
      .query("deposits")
      .withIndex("by_transactionReference", (q) => q.eq("transactionReference", cleanRef))
      .collect();
    const credited = refMatches.find(
      (d) => d.status === "approved" || d.status === "credited",
    );
    const deposit =
      refMatches.find(
        (d) => d.status === "pending" || d.status === "pending_review",
      ) ?? null;

    if (credited) {
      if (!deposit) {
        return { success: true, alreadyCredited: true, depositId: credited._id };
      }
      return { success: false, reason: "duplicate-reference" };
    }

    if (!deposit) return { success: false, reason: "deposit-not-found" };

    // Strict amount check
    if (!Number.isFinite(args.verifiedAmount) || args.verifiedAmount <= 0) {
      return { success: false, reason: "deposit-amount-mismatch" };
    }
    const expectedSantims = Math.round(deposit.amount * 100);
    const verifiedSantims = Math.round(args.verifiedAmount * 100);
    if (expectedSantims !== verifiedSantims || expectedSantims <= 0) {
      return { success: false, reason: "deposit-amount-mismatch" };
    }

    const wallet = await ctx.db.get(deposit.walletId);
    if (!wallet) return { success: false, reason: "wallet-not-found" };
    if (wallet.status === "frozen" || wallet.depositsRestricted) {
      return { success: false, reason: "wallet-restricted" };
    }

    const now = Date.now();
    const currentSantims =
      wallet.availableSantims ?? Math.round(wallet.availableBalance * 100);
    const newSantims = currentSantims + expectedSantims;
    const lockedSantims =
      wallet.lockedSantims ?? Math.round((wallet.lockedBalance ?? 0) * 100);

    await postLedgerEntry(ctx, {
      userId: deposit.userId,
      walletId: wallet._id,
      entryType: "deposit_credit",
      amountSantims: expectedSantims,
      balanceAfterSantims: newSantims,
      lockedAfterSantims: lockedSantims,
      referenceType: "deposit",
      referenceId: deposit._id,
      idempotencyKey: `deposit_verify_et_${deposit._id}`,
      description: `Auto-verified via Verify.et Webhook (${args.provider})`,
      metadata: JSON.stringify({
        provider: args.provider,
        transactionReference: cleanRef,
        senderName: args.senderName,
        senderPhone: args.senderPhone,
        rawVerifyData: args.rawVerifyData,
        verifiedAt: now,
      }),
      now,
    });

    await ctx.db.patch(deposit._id, {
      status: "approved",
      verificationMethod: "verify_et",
      verifiedBy: "verify_et",
      verificationNote: `Auto-verified via Verify.et Webhook (${args.provider})`,
      verifyEtData: args.rawVerifyData,
      reviewedAt: now,
    });

    await ctx.db.patch(wallet._id, {
      availableBalance: wallet.availableBalance + deposit.amount,
      availableSantims: newSantims,
      totalDeposited: (wallet.totalDeposited ?? 0) + deposit.amount,
      updatedAt: now,
    });

    await createNotification(ctx, {
      userId: deposit.userId,
      type: "deposit_approved",
      title: "Deposit Auto-Verified! 🎉",
      message: `Your deposit of ${deposit.amount} ETB has been confirmed and credited to your wallet.`,
      link: `/wallet?tab=history&txId=${deposit._id}`,
    });

    return { success: true, depositId: deposit._id };
  },
});

export const reject = mutation({
  args: {
    depositId: v.id("deposits"),
    reason: v.string(),
    verificationNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const deposit = await ctx.db.get(args.depositId);
    if (!deposit) throw new Error("deposit-not-found");
    if (deposit.status !== "pending" && deposit.status !== "pending_review") {
      throw new Error("deposit-not-pending");
    }

    const reason = args.reason.trim();
    if (!reason) {
      throw new Error("reason-required");
    }

    const now = Date.now();
    await ctx.db.patch(deposit._id, {
      status: "rejected",
      rejectionReason: reason,
      verificationNote: args.verificationNote?.trim() || undefined,
      reviewedBy: admin._id,
      reviewedByClerkId: admin.clerkId,
      reviewedAt: now,
    });

    await createNotification(ctx, {
      userId: deposit.userId,
      type: "deposit_rejected",
      title: "Deposit Rejected",
      message: `Your deposit request for ${deposit.amount} ETB was declined. Reason: ${reason}`,
      link: `/wallet?tab=history&txId=${deposit._id}`,
    });

    return { success: true, depositId: deposit._id };
  },
});

export const myDeposits = query({
  args: {},
  handler: async (ctx) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const deposits = await ctx.db
      .query("deposits")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .order("desc")
      .take(50);

    return await Promise.all(
      deposits.map(async (d) => {
        const screenshotUrl = d.screenshotId
          ? await ctx.storage.getUrl(d.screenshotId)
          : null;
        return {
          ...d,
          screenshotUrl,
        };
      }),
    );
  },
});

export const pendingDeposits = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const [pendingRows, reviewRows] = await Promise.all([
      ctx.db
        .query("deposits")
        .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
        .order("desc")
        .take(100),
      ctx.db
        .query("deposits")
        .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending_review"))
        .order("desc")
        .take(100),
    ]);
    const pending = [...pendingRows, ...reviewRows].sort(
      (a, b) => b.createdAt - a.createdAt,
    );

    const playerIds = Array.from(new Set(pending.map((d) => d.userId)));
    const playerDocs = await Promise.all(playerIds.map((id) => ctx.db.get(id)));
    const playerMap = new Map(playerIds.map((id, i) => [id, playerDocs[i]]));

    return await Promise.all(
      pending.map(async (d) => {
        const player = playerMap.get(d.userId);
        const screenshotUrl = d.screenshotId
          ? await ctx.storage.getUrl(d.screenshotId)
          : null;
        return {
          ...d,
          username: player?.username ?? "Unknown",
          userEmail: player?.email,
          screenshotUrl,
        };
      }),
    );
  },
});

export const listAdminDeposits = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("pending"),
        v.literal("pending_review"),
        v.literal("approved"),
        v.literal("credited"),
        v.literal("rejected"),
      ),
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 100;

    let filtered;
    if (!args.status || args.status === "all") {
      filtered = await ctx.db
        .query("deposits")
        .withIndex("by_createdAt")
        .order("desc")
        .take(limit);
    } else if (args.status === "pending") {
      const [pendingRows, reviewRows] = await Promise.all([
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
          .order("desc")
          .take(limit),
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending_review"))
          .order("desc")
          .take(limit),
      ]);
      filtered = [...pendingRows, ...reviewRows]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit);
    } else if (args.status === "approved" || args.status === "credited") {
      const [approvedRows, creditedRows] = await Promise.all([
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "approved"))
          .order("desc")
          .take(limit),
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "credited"))
          .order("desc")
          .take(limit),
      ]);
      filtered = [...approvedRows, ...creditedRows]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit);
    } else {
      filtered = await ctx.db
        .query("deposits")
        .withIndex("by_status_and_createdAt", (q) => q.eq("status", args.status as "pending_review" | "rejected"))
        .order("desc")
        .take(limit);
    }

    const playerIds = Array.from(new Set(filtered.map((d) => d.userId)));
    const reviewerClerkIds = Array.from(
      new Set(filtered.map((d) => d.reviewedByClerkId).filter((id): id is string => Boolean(id))),
    );
    const reviewerPlayerIds = Array.from(
      new Set(filtered.map((d) => d.reviewedBy).filter((id): id is NonNullable<typeof id> => Boolean(id))),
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

    return await Promise.all(
      filtered.map(async (d) => {
        const player = playerMap.get(d.userId);
        const screenshotUrl = d.screenshotId
          ? await ctx.storage.getUrl(d.screenshotId)
          : null;
        const staffName = d.reviewedByClerkId
          ? staffMap.get(d.reviewedByClerkId)?.displayName
          : undefined;
        const reviewerName =
          staffName ?? (d.reviewedBy ? reviewerMap.get(d.reviewedBy)?.username : undefined);

        return {
          ...d,
          username: player?.username ?? "Unknown",
          userEmail: player?.email,
          userClerkId: player?.clerkId,
          screenshotUrl,
          reviewerName,
        };
      }),
    );
  },
});

export const cleanupTestDeposits = internalMutation({
  args: {
    references: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const refs = args.references ?? ["DJD3R2PK30", "DJD3R2PK3B"];
    let deletedCount = 0;
    for (const ref of refs) {
      const existing = await ctx.db
        .query("deposits")
        .withIndex("by_transactionReference", (q) =>
          q.eq("transactionReference", ref.trim()),
        )
        .collect();
      for (const d of existing) {
        await ctx.db.delete(d._id);
        deletedCount++;
      }
    }
    return { success: true, deletedCount };
  },
});

export const myDepositsPaginated = query({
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
        .query("deposits")
        .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
        .order("desc")
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
      ctx.db
        .query("deposits")
        .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
        .take(MAX_COUNT_SCAN),
    ]);

    const enriched = await Promise.all(
      pageResult.page.map(async (d) => ({
        ...d,
        screenshotUrl: d.screenshotId ? await ctx.storage.getUrl(d.screenshotId) : null,
      })),
    );

    return buildCursorPage({
      items: enriched,
      page: args.page,
      pageSize,
      totalCount: totalRows.length,
      continueCursor: pageResult.isDone ? null : pageResult.continueCursor,
      isDone: pageResult.isDone,
    });
  },
});

export const listAdminDepositsPaginated = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("all"),
        v.literal("pending"),
        v.literal("pending_review"),
        v.literal("approved"),
        v.literal("credited"),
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
    const hasSearch = Boolean(args.search && args.search.trim().length > 0);
    const status = args.status ?? "all";

    let pageDocs: Doc<"deposits">[] = [];
    let totalCount = 0;
    let continueCursor: string | null = null;
    let isDone = true;

    const enrichAdminDeposits = async (rows: Doc<"deposits">[]) => {
      const playerIds = Array.from(new Set(rows.map((d) => d.userId)));
      const reviewerClerkIds = Array.from(
        new Set(rows.map((d) => d.reviewedByClerkId).filter((id): id is string => Boolean(id))),
      );
      const reviewerPlayerIds = Array.from(
        new Set(rows.map((d) => d.reviewedBy).filter((id): id is NonNullable<typeof id> => Boolean(id))),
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

      return await Promise.all(
        rows.map(async (d) => {
          const player = playerMap.get(d.userId);
          const screenshotUrl = d.screenshotId
            ? await ctx.storage.getUrl(d.screenshotId)
            : null;
          const staffName = d.reviewedByClerkId
            ? staffMap.get(d.reviewedByClerkId)?.displayName
            : undefined;
          const reviewerName =
            staffName ?? (d.reviewedBy ? reviewerMap.get(d.reviewedBy)?.username : undefined);

          return {
            ...d,
            username: player?.username ?? "Unknown",
            userEmail: player?.email,
            userClerkId: player?.clerkId,
            screenshotUrl,
            reviewerName,
          };
        }),
      );
    };

    if (!hasSearch && (status === "all" || status === "pending_review" || status === "rejected")) {
      const [pageResult, totalRows] =
        status === "all"
          ? await Promise.all([
              ctx.db
                .query("deposits")
                .withIndex("by_createdAt")
                .order("desc")
                .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
              ctx.db.query("deposits").withIndex("by_createdAt").take(MAX_COUNT_SCAN),
            ])
          : await Promise.all([
              ctx.db
                .query("deposits")
                .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
                .order("desc")
                .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
              ctx.db
                .query("deposits")
                .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
                .take(MAX_COUNT_SCAN),
            ]);

      pageDocs = pageResult.page;
      totalCount = totalRows.length;
      isDone = pageResult.isDone;
      continueCursor = isDone ? null : pageResult.continueCursor;
      return buildCursorPage({
        items: await enrichAdminDeposits(pageDocs),
        page: args.page,
        pageSize,
        totalCount,
        continueCursor,
        isDone,
      });
    }

    let raw: Doc<"deposits">[] = [];
    if (status === "pending") {
      const [a, b] = await Promise.all([
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending"))
          .order("desc")
          .take(MAX_COUNT_SCAN),
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "pending_review"))
          .order("desc")
          .take(MAX_COUNT_SCAN),
      ]);
      raw = [...a, ...b].sort((x, y) => y.createdAt - x.createdAt);
    } else if (status === "approved" || status === "credited") {
      const [a, b] = await Promise.all([
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "approved"))
          .order("desc")
          .take(MAX_COUNT_SCAN),
        ctx.db
          .query("deposits")
          .withIndex("by_status_and_createdAt", (q) => q.eq("status", "credited"))
          .order("desc")
          .take(MAX_COUNT_SCAN),
      ]);
      raw = [...a, ...b].sort((x, y) => y.createdAt - x.createdAt);
    } else if (status === "all") {
      raw = await ctx.db.query("deposits").withIndex("by_createdAt").order("desc").take(MAX_COUNT_SCAN);
    } else {
      raw = await ctx.db
        .query("deposits")
        .withIndex("by_status_and_createdAt", (q) => q.eq("status", status))
        .order("desc")
        .take(MAX_COUNT_SCAN);
    }

    if (hasSearch) {
      const enrichedAll = await enrichAdminDeposits(raw);
      const q = args.search!.toLowerCase().trim();
      const matched = enrichedAll.filter(
        (d) =>
          d.username.toLowerCase().includes(q) ||
          d.code.toLowerCase().includes(q) ||
          (d.transactionReference && d.transactionReference.toLowerCase().includes(q)) ||
          (d.senderInfo && d.senderInfo.toLowerCase().includes(q)),
      );
      return buildOffsetPage(matched, args.page, pageSize);
    }

    const sliced = buildOffsetPage(raw, args.page, pageSize);
    return {
      ...sliced,
      items: await enrichAdminDeposits(sliced.items),
    };
  },
});
