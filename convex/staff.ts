// convex/staff.ts
// Dedicated non-player Admin & Owner identity management, portal session resolution,
// and Owner-only platform governance controls.
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  ALL_ADMIN_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  isStaffOrOwnerIdentity,
  playerForIdentity,
  requireAdmin,
  requireOwner,
  resolvePortalPrincipal,
} from "./lib/auth";
import { vPaymentChannelKey, vChannelStatus } from "./financial/validators";
import { buildCursorPage, clampPageSize, MAX_COUNT_SCAN } from "./lib/pagination";

/**
 * Authoritative session role query used by Next.js /admin, /owner, and <PlayerSync />.
 * Never creates a `players` row.
 */
export const getPortalSession = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return {
        authenticated: false as const,
        role: "guest" as const,
        permissions: [] as string[],
        hasPlayerProfile: false,
      };
    }

    const principal = await resolvePortalPrincipal(ctx);
    if (principal) {
      return {
        authenticated: true as const,
        clerkId: principal.clerkId,
        email: principal.email,
        displayName: principal.username,
        role: principal.role,
        permissions: principal.permissions,
        staffAccountId: principal.staffAccountId,
        hasPlayerProfile: principal._id !== undefined,
        playerUsername: principal._id !== undefined ? principal.username : undefined,
      };
    }

    const existingPlayer = await playerForIdentity(ctx, identity);

    if (existingPlayer) {
      return {
        authenticated: true as const,
        clerkId: identity.subject,
        email: existingPlayer.email ?? identity.email,
        displayName: existingPlayer.displayName ?? existingPlayer.username,
        role: "player" as const,
        permissions: [] as string[],
        hasPlayerProfile: true,
        playerUsername: existingPlayer.username,
      };
    }

    return {
      authenticated: true as const,
      clerkId: identity.subject,
      email: identity.email,
      displayName: identity.name ?? identity.nickname ?? identity.email ?? "User",
      role: "unregistered" as const,
      permissions: [] as string[],
      hasPlayerProfile: false,
    };
  },
});

/**
 * Ensures `systemConfig` and the Owner's `staffAccounts` record exist when the Owner signs in.
 * Never provisions a `players` document.
 */
export const ensureOwnerBootstrap = mutation({
  args: {},
  handler: async (ctx) => {
    const { identity, principal } = await requireOwner(ctx);
    const now = Date.now();
    const email = (identity.email ?? principal.email)?.trim().toLowerCase();

    const sys = await ctx.db
      .query("systemConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();

    if (!sys) {
      await ctx.db.insert("systemConfig", {
        key: "default",
        owner_identity: identity.subject,
        solvency_coverage_multiplier_bps: 10500,
        operating_buffer_santims: BigInt(500000),
        maintenance_mode: false,
        updatedAt: now,
      });
    } else if (!sys.owner_identity) {
      await ctx.db.patch(sys._id, {
        owner_identity: identity.subject,
        updatedAt: now,
      });
    }

    const existingStaff = await ctx.db
      .query("staffAccounts")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .first();

    if (!existingStaff) {
      await ctx.db.insert("staffAccounts", {
        clerkId: identity.subject,
        email,
        displayName: principal.username || "Platform Owner",
        role: "owner",
        permissions: [...ALL_ADMIN_PERMISSIONS],
        isActive: true,
        createdAt: now,
        updatedAt: now,
        createdByClerkId: identity.subject,
      });
    }

    return {
      ok: true,
      clerkId: identity.subject,
      role: "owner" as const,
    };
  },
});

/**
 * Allows the Owner to safely archive/detach an old legacy `players` record that existed
 * under the Owner's Clerk identity before Admin/Owner separation.
 */
export const detachLegacyOwnerPlayer = mutation({
  args: {},
  handler: async (ctx) => {
    const { identity, player } = await requireOwner(ctx);
    if (!player) {
      return { detached: false, reason: "no-legacy-player-row" as const };
    }

    const wallet = await ctx.db
      .query("wallets")
      .withIndex("by_userId", (q) => q.eq("userId", player._id))
      .unique();
    const totalBalance = (wallet?.availableBalance ?? 0) + (wallet?.lockedBalance ?? 0);
    if (totalBalance > 0) {
      throw new Error("cannot-detach-legacy-player-with-nonzero-balance");
    }

    const activeWhite = await ctx.db
      .query("games")
      .withIndex("by_whiteId_and_status", (q) => q.eq("whiteId", player._id).eq("status", "active"))
      .first();
    const activeBlack = await ctx.db
      .query("games")
      .withIndex("by_blackId_and_status", (q) => q.eq("blackId", player._id).eq("status", "active"))
      .first();
    if (activeWhite || activeBlack) {
      throw new Error("cannot-detach-legacy-player-with-active-game");
    }

    const suffix = Date.now();
    await ctx.db.patch(player._id, {
      clerkId: `detached_owner_${player.clerkId}_${suffix}`,
      tokenIdentifier: `detached_owner_${player.tokenIdentifier}_${suffix}`,
      email: player.email ? `detached+${suffix}+${player.email}` : undefined,
      adminRole: undefined,
    });

    await ctx.db.insert("auditLogs", {
      auditId: `audit_detach_owner_${suffix}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: "detach_legacy_owner_player_profile",
      resourceType: "player",
      resourceId: String(player._id),
      timestamp: suffix,
    });

    return { detached: true };
  },
});

export const listStaffAccounts = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const staff = await ctx.db.query("staffAccounts").order("desc").take(100);
    return staff;
  },
});

/**
 * Owner creates or updates a Staff Admin account.
 * Rejects Clerk IDs/emails already registered as Players to preserve strict role separation.
 */
export const upsertStaffAccount = mutation({
  args: {
    clerkId: v.string(),
    email: v.optional(v.string()),
    displayName: v.string(),
    permissions: v.array(v.string()),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { identity } = await requireOwner(ctx);
    const clerkId = args.clerkId.trim();
    const email = args.email?.trim().toLowerCase() || undefined;
    const displayName = args.displayName.trim();

    if (!clerkId) throw new Error("clerk-id-required");
    if (!displayName) throw new Error("display-name-required");

    // Reject linking an existing regular Player account as staff.
    const existingPlayerByClerk = await ctx.db
      .query("players")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();
    if (existingPlayerByClerk && !(existingPlayerByClerk as { adminRole?: string }).adminRole) {
      throw new Error(
        "existing-player-cannot-be-staff: Create a separate dedicated Clerk account for this Admin instead of using a Player account.",
      );
    }

    if (email) {
      const existingPlayerByEmail = await ctx.db
        .query("players")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first();
      if (existingPlayerByEmail && !(existingPlayerByEmail as { adminRole?: string }).adminRole) {
        throw new Error(
          "existing-player-cannot-be-staff: That email already belongs to a Player account. Use a separate Admin email/account.",
        );
      }
    }

    const now = Date.now();
    const existing = await ctx.db
      .query("staffAccounts")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();

    const cleanPerms =
      args.permissions.length > 0 ? Array.from(new Set(args.permissions)) : [...DEFAULT_STAFF_PERMISSIONS];

    if (existing) {
      if (existing.role === "owner") {
        throw new Error("cannot-downgrade-owner-account");
      }
      await ctx.db.patch(existing._id, {
        email,
        displayName,
        permissions: cleanPerms,
        isActive: args.isActive,
        updatedAt: now,
      });

      await ctx.db.insert("auditLogs", {
        auditId: `audit_staff_upd_${now}`,
        actorId: identity.subject,
        actorRole: "owner",
        action: "update_staff_account",
        resourceType: "staffAccount",
        resourceId: String(existing._id),
        newState: JSON.stringify({ clerkId, email, displayName, permissions: cleanPerms, isActive: args.isActive }),
        timestamp: now,
      });
      return { id: existing._id, action: "updated" as const };
    }

    const id = await ctx.db.insert("staffAccounts", {
      clerkId,
      email,
      displayName,
      role: "staff_admin",
      permissions: cleanPerms,
      isActive: args.isActive,
      createdAt: now,
      updatedAt: now,
      createdByClerkId: identity.subject,
    });

    await ctx.db.insert("auditLogs", {
      auditId: `audit_staff_add_${now}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: "create_staff_account",
      resourceType: "staffAccount",
      resourceId: String(id),
      newState: JSON.stringify({ clerkId, email, displayName, permissions: cleanPerms, isActive: args.isActive }),
      timestamp: now,
    });

    return { id, action: "created" as const };
  },
});

export const setStaffAccountActive = mutation({
  args: {
    staffAccountId: v.id("staffAccounts"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { identity } = await requireOwner(ctx);
    const staff = await ctx.db.get("staffAccounts", args.staffAccountId);
    if (!staff) throw new Error("staff-account-not-found");
    if (staff.role === "owner") throw new Error("cannot-suspend-owner");

    const now = Date.now();
    await ctx.db.patch(staff._id, {
      isActive: args.isActive,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      auditId: `audit_staff_toggle_${now}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: args.isActive ? "activate_staff_account" : "suspend_staff_account",
      resourceType: "staffAccount",
      resourceId: String(staff._id),
      timestamp: now,
    });

    return { ok: true };
  },
});

export const getGovernanceOverview = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const systemConfig = await ctx.db
      .query("systemConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
    const financialConfig = await ctx.db
      .query("financialConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
    const channels = await ctx.db.query("paymentChannels").collect();
    const tariffs = await ctx.db.query("providerTariffs").take(50);
    const payouts = await ctx.db.query("ownerPayoutRequests").order("desc").take(25);
    const reconciliations = await ctx.db.query("dailyReconciliations").order("desc").take(14);
    const auditLogs = await ctx.db.query("auditLogs").order("desc").take(40);
    const staffAccounts = await ctx.db.query("staffAccounts").order("desc").take(50);

    return {
      systemConfig: systemConfig
        ? {
            ownerIdentity: systemConfig.owner_identity,
            solvencyCoverageMultiplierBps: systemConfig.solvency_coverage_multiplier_bps,
            operatingBufferSantims: Number(systemConfig.operating_buffer_santims),
            maintenanceMode: systemConfig.maintenance_mode,
            updatedAt: systemConfig.updatedAt,
          }
        : null,
      financialConfig,
      channels: channels.map((c) => ({
        ...c,
        minDepositSantims: Number(c.minDepositSantims),
        maxDepositSantims: Number(c.maxDepositSantims),
        minWithdrawalSantims: Number(c.minWithdrawalSantims),
        maxWithdrawalSantims: Number(c.maxWithdrawalSantims),
      })),
      tariffs: tariffs.map((t) => ({
        ...t,
        minAmountSantims: Number(t.minAmountSantims),
        maxAmountSantims: Number(t.maxAmountSantims),
        fixedFeeSantims: Number(t.fixedFeeSantims),
      })),
      ownerPayouts: payouts.map((p) => ({
        ...p,
        requestedAmountSantims: Number(p.requestedAmountSantims),
        distributableCapSantims: Number(p.distributableCapSantims),
      })),
      reconciliations: reconciliations.map((r) => ({
        ...r,
        openingCashSantims: Number(r.openingCashSantims),
        closingCashSantims: Number(r.closingCashSantims),
        clearedCashSantims: Number(r.clearedCashSantims),
        providerClearingSantims: Number(r.providerClearingSantims),
        totalLiabilitiesSantims: Number(r.totalLiabilitiesSantims),
        discrepancySantims: Number(r.discrepancySantims),
      })),
      auditLogs,
      staffAccounts,
    };
  },
});

export const updateSystemGovernance = mutation({
  args: {
    maintenanceMode: v.boolean(),
    solvencyCoverageMultiplierBps: v.number(),
    operatingBufferSantims: v.number(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { identity } = await requireOwner(ctx);
    if (!args.reason.trim()) throw new Error("reason-required");
    if (args.solvencyCoverageMultiplierBps < 10000) {
      throw new Error("solvency-multiplier-must-be-at-least-10000-bps");
    }
    if (args.operatingBufferSantims < 0) {
      throw new Error("operating-buffer-cannot-be-negative");
    }

    const now = Date.now();
    const existing = await ctx.db
      .query("systemConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();

    const previousState = existing
      ? JSON.stringify({
          maintenanceMode: existing.maintenance_mode,
          solvencyCoverageMultiplierBps: existing.solvency_coverage_multiplier_bps,
          operatingBufferSantims: Number(existing.operating_buffer_santims),
        })
      : undefined;

    if (existing) {
      await ctx.db.patch(existing._id, {
        maintenance_mode: args.maintenanceMode,
        solvency_coverage_multiplier_bps: Math.round(args.solvencyCoverageMultiplierBps),
        operating_buffer_santims: BigInt(Math.round(args.operatingBufferSantims)),
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("systemConfig", {
        key: "default",
        owner_identity: identity.subject,
        maintenance_mode: args.maintenanceMode,
        solvency_coverage_multiplier_bps: Math.round(args.solvencyCoverageMultiplierBps),
        operating_buffer_santims: BigInt(Math.round(args.operatingBufferSantims)),
        updatedAt: now,
      });
    }

    await ctx.db.insert("auditLogs", {
      auditId: `audit_gov_${now}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: "update_system_governance",
      resourceType: "systemConfig",
      resourceId: "default",
      previousState,
      newState: JSON.stringify({
        maintenanceMode: args.maintenanceMode,
        solvencyCoverageMultiplierBps: args.solvencyCoverageMultiplierBps,
        operatingBufferSantims: args.operatingBufferSantims,
        reason: args.reason,
      }),
      timestamp: now,
    });

    return { ok: true };
  },
});

export const updatePaymentChannelConfig = mutation({
  args: {
    channelKey: vPaymentChannelKey,
    status: vChannelStatus,
    inflowEnabled: v.boolean(),
    outflowEnabled: v.boolean(),
    minDepositSantims: v.number(),
    maxDepositSantims: v.number(),
    minWithdrawalSantims: v.number(),
    maxWithdrawalSantims: v.number(),
  },
  handler: async (ctx, args) => {
    const { identity } = await requireOwner(ctx);
    const channel = await ctx.db
      .query("paymentChannels")
      .withIndex("by_channelKey", (q) => q.eq("channelKey", args.channelKey))
      .unique();
    if (!channel) throw new Error("channel-not-found");

    // Preserve OD-04 protection on CBE Birr
    if (args.channelKey === "cbe_birr" && args.status === "active") {
      throw new Error("ERR_OD04_CBE_BIRR_DISABLED");
    }

    const now = Date.now();
    await ctx.db.patch(channel._id, {
      status: args.status,
      inflowEnabled: args.inflowEnabled,
      outflowEnabled: args.outflowEnabled,
      minDepositSantims: BigInt(Math.max(0, Math.round(args.minDepositSantims))),
      maxDepositSantims: BigInt(Math.max(0, Math.round(args.maxDepositSantims))),
      minWithdrawalSantims: BigInt(Math.max(0, Math.round(args.minWithdrawalSantims))),
      maxWithdrawalSantims: BigInt(Math.max(0, Math.round(args.maxWithdrawalSantims))),
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      auditId: `audit_ch_${args.channelKey}_${now}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: "update_payment_channel",
      resourceType: "paymentChannel",
      resourceId: args.channelKey,
      newState: JSON.stringify(args),
      timestamp: now,
    });

    return { ok: true };
  },
});

export const updateFinancialConfigRates = mutation({
  args: {
    commissionRateBasisPoints: v.number(),
    depositFeeRateBasisPoints: v.number(),
    withdrawalFeeRateBasisPoints: v.number(),
    minDepositSantims: v.number(),
    maxDepositSantims: v.number(),
    minWithdrawalSantims: v.number(),
    maxWithdrawalSantims: v.number(),
  },
  handler: async (ctx, args) => {
    const { identity, principal } = await requireOwner(ctx);
    const now = Date.now();
    const existing = await ctx.db
      .query("financialConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        ...args,
        updatedAt: now,
        updatedBy: principal._id,
        updatedByClerkId: identity.subject,
      });
    } else {
      await ctx.db.insert("financialConfig", {
        key: "default",
        ...args,
        depositFeeMode: "additive",
        withdrawalFeeMode: "additive",
        updatedAt: now,
        updatedBy: principal._id,
        updatedByClerkId: identity.subject,
      });
    }

    await ctx.db.insert("auditLogs", {
      auditId: `audit_fin_cfg_${now}`,
      actorId: identity.subject,
      actorRole: "owner",
      action: "update_financial_config",
      resourceType: "financialConfig",
      resourceId: "default",
      newState: JSON.stringify(args),
      timestamp: now,
    });

    return { ok: true };
  },
});

export const listOwnerPayoutsPaginated = query({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const pageSize = clampPageSize(args.pageSize);
    const [pageResult, totalRows] = await Promise.all([
      ctx.db
        .query("ownerPayoutRequests")
        .withIndex("by_createdAt")
        .order("desc")
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
      ctx.db.query("ownerPayoutRequests").withIndex("by_createdAt").take(MAX_COUNT_SCAN),
    ]);

    return buildCursorPage({
      items: pageResult.page.map((p) => ({
        ...p,
        requestedAmountSantims: Number(p.requestedAmountSantims),
        distributableCapSantims: Number(p.distributableCapSantims),
      })),
      page: args.page,
      pageSize,
      totalCount: totalRows.length,
      continueCursor: pageResult.isDone ? null : pageResult.continueCursor,
      isDone: pageResult.isDone,
    });
  },
});

export const listAuditLogsPaginated = query({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const pageSize = clampPageSize(args.pageSize);
    const [pageResult, totalRows] = await Promise.all([
      ctx.db
        .query("auditLogs")
        .withIndex("by_timestamp")
        .order("desc")
        .paginate({ cursor: args.cursor ?? null, numItems: pageSize }),
      ctx.db.query("auditLogs").withIndex("by_timestamp").take(MAX_COUNT_SCAN),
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

export const logPiiAccess = mutation({
  args: {
    context: v.optional(v.string()),
    unmask: v.boolean(),
  },
  handler: async (ctx, args) => {
    const principal = await requireAdmin(ctx);
    const now = Date.now();
    const reason =
      args.context?.trim() ||
      (args.unmask
        ? "Staff admin unmasked player payment PII"
        : "Staff admin masked player payment PII");

    if (args.unmask) {
      await ctx.db.insert("financialAuditLogs", {
        adminId: principal._id,
        adminClerkId: principal.clerkId,
        action: "view_pii",
        reason,
        metadata: JSON.stringify({
          role: principal.role,
          staffAccountId: principal.staffAccountId ?? null,
        }),
        createdAt: now,
      });

      await ctx.db.insert("auditLogs", {
        auditId: `audit_pii_${now}_${principal.clerkId.slice(-6)}`,
        actorId: principal.clerkId,
        actorRole: principal.role,
        action: "view_pii",
        resourceType: "pii_reveal",
        resourceId: "admin_finance_session",
        newState: JSON.stringify({ unmask: true, reason }),
        timestamp: now,
      });
    }

    return { ok: true, unmasked: args.unmask, loggedAt: now };
  },
});

export { isStaffOrOwnerIdentity };
