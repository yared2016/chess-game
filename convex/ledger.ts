// convex/ledger.ts — Authoritative Immutable Financial Ledger
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin, requirePlayer, optionalPlayer } from "./lib/auth";
import { vLedgerEntryType } from "./lib/validators";
import { buildCursorPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

export interface PostEntryArgs {
  userId: Id<"players">;
  walletId: Id<"wallets">;
  entryType:
    | "deposit_credit"
    | "deposit_fee"
    | "chapa_vat"
    | "match_lock"
    | "match_unlock"
    | "match_payout"
    | "match_loss"
    | "platform_commission"
    | "withdrawal_reserve"
    | "withdrawal_fee"
    | "withdrawal_complete"
    | "withdrawal_reversal"
    | "admin_adjustment";
  amountSantims: number;
  balanceAfterSantims: number;
  lockedAfterSantims: number;
  referenceType: "deposit" | "withdrawal" | "match" | "admin" | "system";
  referenceId: string;
  idempotencyKey: string;
  description: string;
  metadata?: string;
  now?: number;
}

/**
 * Low-level atomic ledger posting helper.
 * Enforces idempotency via idempotencyKey index.
 */
export async function postLedgerEntry(
  ctx: MutationCtx,
  args: PostEntryArgs
): Promise<Id<"financialLedger">> {
  const existing = await ctx.db
    .query("financialLedger")
    .withIndex("by_idempotencyKey", (q) => q.eq("idempotencyKey", args.idempotencyKey))
    .unique();

  if (existing) {
    return existing._id;
  }

  const now = args.now ?? Date.now();
  return await ctx.db.insert("financialLedger", {
    userId: args.userId,
    walletId: args.walletId,
    entryType: args.entryType,
    amountSantims: args.amountSantims,
    balanceAfterSantims: args.balanceAfterSantims,
    lockedAfterSantims: args.lockedAfterSantims,
    referenceType: args.referenceType,
    referenceId: args.referenceId,
    idempotencyKey: args.idempotencyKey,
    description: args.description,
    metadata: args.metadata,
    createdAt: now,
  });
}

/**
 * Query user's own ledger history (immutable transaction records).
 */
export const myLedger = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const player = await optionalPlayer(ctx);
    if (!player) return [];
    const limit = args.limit ?? 50;

    return await ctx.db
      .query("financialLedger")
      .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
      .order("desc")
      .take(limit);
  },
});

/**
 * Cursor-paginated ledger history (<= 10 per page) backed by composite index.
 */
export const myLedgerPaginated = query({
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
        .query("financialLedger")
        .withIndex("by_userId_and_createdAt", (q) => q.eq("userId", player._id))
        .order("desc")
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
      ctx.db
        .query("financialLedger")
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

/**
 * Admin query for ledger exploration with filtering.
 */
export const adminLedger = query({
  args: {
    userId: v.optional(v.id("players")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 100;

    if (args.userId) {
      return await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", args.userId!))
        .order("desc")
        .take(limit);
    }

    return await ctx.db
      .query("financialLedger")
      .withIndex("by_createdAt")
      .order("desc")
      .take(limit);
  },
});
