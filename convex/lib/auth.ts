// convex/lib/auth.ts
import type { UserIdentity } from "convex/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export type AnyCtx = QueryCtx | MutationCtx;

export async function requireIdentity(ctx: AnyCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
  return identity;
}

export async function playerForIdentity(
  ctx: AnyCtx,
  identity: UserIdentity,
): Promise<Doc<"players"> | null> {
  const byToken = await ctx.db
    .query("players")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .first();
  if (byToken !== null) return byToken;

  return await ctx.db
    .query("players")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .first();
}

export type AdminPermission =
  | "approve_tier2_deposits"
  | "review_withdrawals"
  | "freeze_wallets"
  | "view_ledger"
  | "manage_fair_play"
  | "manage_feedback"
  | "manage_players"
  | "approve_owner_payouts"
  | "manage_tariffs"
  | "manage_channels"
  | "system_governance";

export const DEFAULT_STAFF_PERMISSIONS: AdminPermission[] = [
  "approve_tier2_deposits",
  "review_withdrawals",
  "freeze_wallets",
  "view_ledger",
  "manage_fair_play",
  "manage_feedback",
  "manage_players",
];

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  ...DEFAULT_STAFF_PERMISSIONS,
  "approve_owner_payouts",
  "manage_tariffs",
  "manage_channels",
  "system_governance",
];

export const OWNER_EMAILS = new Set(["yaredusk@gmail.com", "yaredusk0@gmail.com"]);
export const ADMIN_EMAILS = new Set(["yaredusk@gmail.com", "yaredusk0@gmail.com"]);

export const DEFAULT_OWNER_CLERK_ID = "user_3JfrI7CJEW9GIMo1UsEAvK9M0Ki";

export interface AdminPrincipal {
  identity: UserIdentity;
  clerkId: string;
  email?: string;
  username: string;
  role: "owner" | "staff_admin";
  permissions: string[];
  staffAccountId?: Id<"staffAccounts">;
  /** Populated only if a legacy `players` record matches this identity. */
  _id?: Id<"players">;
}

function normalizedEmail(identity: UserIdentity): string {
  return (identity.email ?? "").trim().toLowerCase();
}

export function getConfiguredOwnerEmails(): Set<string> {
  const emails = new Set<string>(OWNER_EMAILS);
  const envOwnerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (envOwnerEmail) emails.add(envOwnerEmail);
  return emails;
}

async function loadDefaultSystemConfig(ctx: AnyCtx): Promise<Doc<"systemConfig"> | null> {
  try {
    return await ctx.db
      .query("systemConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
  } catch {
    return null;
  }
}

export async function getOwnerClerkId(ctx: AnyCtx): Promise<string | null> {
  const systemConfig = await loadDefaultSystemConfig(ctx);
  if (systemConfig?.owner_identity) {
    return systemConfig.owner_identity;
  }
  return process.env.OWNER_CLERK_ID || process.env.ADMIN_CLERK_ID || DEFAULT_OWNER_CLERK_ID;
}

async function lookupStaffAccount(
  ctx: AnyCtx,
  identity: UserIdentity,
): Promise<Doc<"staffAccounts"> | null> {
  const byClerk = await ctx.db
    .query("staffAccounts")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .first();
  if (byClerk !== null) return byClerk;

  const email = normalizedEmail(identity);
  if (!email) return null;
  return await ctx.db
    .query("staffAccounts")
    .withIndex("by_email", (q) => q.eq("email", email))
    .first();
}

/**
 * Resolves whether an authenticated Clerk identity is a privileged Owner or Staff Admin.
 * Never requires or provisions a `players` document.
 */
export async function resolvePortalPrincipal(ctx: AnyCtx): Promise<AdminPrincipal | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  const email = normalizedEmail(identity);
  const ownerEmails = getConfiguredOwnerEmails();
  const [systemConfig, staffAccount, legacyPlayer] = await Promise.all([
    loadDefaultSystemConfig(ctx),
    lookupStaffAccount(ctx, identity),
    playerForIdentity(ctx, identity),
  ]);
  const ownerClerkId =
    systemConfig?.owner_identity ??
    (process.env.OWNER_CLERK_ID || process.env.ADMIN_CLERK_ID || DEFAULT_OWNER_CLERK_ID);
  const legacyPlayerAny = legacyPlayer as (Doc<"players"> & { adminRole?: string }) | null;

  const envOwnerMatch =
    (ownerClerkId !== null && identity.subject === ownerClerkId) ||
    (email.length > 0 && ownerEmails.has(email)) ||
    (legacyPlayerAny?.email !== undefined && ownerEmails.has(legacyPlayerAny.email.toLowerCase()));

  if (
    envOwnerMatch ||
    (staffAccount !== null && staffAccount.isActive && staffAccount.role === "owner") ||
    legacyPlayerAny?.adminRole === "owner"
  ) {
    return {
      identity,
      clerkId: identity.subject,
      email: email || legacyPlayerAny?.email,
      username:
        staffAccount?.displayName ??
        legacyPlayer?.username ??
        identity.name ??
        identity.nickname ??
        email ??
        "Owner",
      role: "owner",
      permissions: [...ALL_ADMIN_PERMISSIONS],
      staffAccountId: staffAccount?._id,
      _id: legacyPlayer?._id,
    };
  }

  const configPerms = systemConfig?.staff_permissions?.[identity.subject];

  if (
    (staffAccount !== null && staffAccount.isActive && staffAccount.role === "staff_admin") ||
    legacyPlayerAny?.adminRole === "staff_admin" ||
    (configPerms !== undefined && configPerms.length > 0)
  ) {
    return {
      identity,
      clerkId: identity.subject,
      email: email || legacyPlayerAny?.email,
      username:
        staffAccount?.displayName ??
        legacyPlayer?.username ??
        identity.name ??
        identity.nickname ??
        email ??
        "Admin",
      role: "staff_admin",
      permissions: staffAccount?.permissions ?? configPerms ?? [...DEFAULT_STAFF_PERMISSIONS],
      staffAccountId: staffAccount?._id,
      _id: legacyPlayer?._id,
    };
  }

  return null;
}

/**
 * True if the caller's Clerk identity belongs to an active Staff Admin or Owner account
 * (either via `staffAccounts` or configured Owner email/Clerk ID).
 */
export async function isStaffOrOwnerIdentity(ctx: AnyCtx, identity: UserIdentity): Promise<boolean> {
  const email = normalizedEmail(identity);
  if (email && getConfiguredOwnerEmails().has(email)) return true;

  const envOwner = process.env.OWNER_CLERK_ID || process.env.ADMIN_CLERK_ID;
  if (envOwner && identity.subject === envOwner) return true;

  try {
    const systemConfig = await ctx.db
      .query("systemConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
    if (systemConfig?.owner_identity && systemConfig.owner_identity === identity.subject) {
      return true;
    }
    if (systemConfig?.staff_permissions?.[identity.subject]?.length) {
      return true;
    }
  } catch {
    // ignore
  }

  const staffAccount = await lookupStaffAccount(ctx, identity);
  return staffAccount !== null && staffAccount.isActive;
}

export async function requirePlayer(ctx: AnyCtx): Promise<Doc<"players">> {
  const identity = await requireIdentity(ctx);
  if (await isStaffOrOwnerIdentity(ctx, identity)) {
    throw new Error("staff-account-cannot-be-player");
  }
  const player = await playerForIdentity(ctx, identity);
  if (player === null) throw new Error("Player not provisioned");
  return player;
}

export async function requireCompletedPlayer(ctx: AnyCtx): Promise<Doc<"players">> {
  const player = await requirePlayer(ctx);
  if (player.profileCompleted !== true) {
    throw new Error("profile-incomplete");
  }
  return player;
}

export async function optionalPlayer(ctx: AnyCtx): Promise<Doc<"players"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  if (await isStaffOrOwnerIdentity(ctx, identity)) return null;
  return await playerForIdentity(ctx, identity);
}

export async function isOwner(ctx: AnyCtx): Promise<boolean> {
  const principal = await resolvePortalPrincipal(ctx);
  return principal?.role === "owner";
}

export async function requireOwner(
  ctx: AnyCtx,
): Promise<{ identity: UserIdentity; principal: AdminPrincipal; player: Doc<"players"> | null }> {
  const principal = await resolvePortalPrincipal(ctx);
  if (!principal || principal.role !== "owner") {
    throw new Error("unauthorized-owner");
  }
  const player = principal._id ? await ctx.db.get("players", principal._id) : null;
  return { identity: principal.identity, principal, player };
}

export async function hasAdminPermission(
  ctx: AnyCtx,
  permission: AdminPermission,
): Promise<boolean> {
  const principal = await resolvePortalPrincipal(ctx);
  if (!principal) return false;
  if (principal.role === "owner") return true;
  return principal.permissions.includes(permission) || principal.permissions.includes("*");
}

export async function requireAdminPermission(
  ctx: AnyCtx,
  permission: AdminPermission,
): Promise<AdminPrincipal> {
  const principal = await resolvePortalPrincipal(ctx);
  if (!principal) throw new Error("unauthorized-admin");
  if (
    principal.role !== "owner" &&
    !principal.permissions.includes(permission) &&
    !principal.permissions.includes("*")
  ) {
    throw new Error(`ERR_INSUFFICIENT_PERMISSIONS: Staff lacks required capability "${permission}".`);
  }
  return principal;
}

export async function requireAdmin(ctx: AnyCtx): Promise<AdminPrincipal> {
  const principal = await resolvePortalPrincipal(ctx);
  if (!principal) {
    throw new Error("unauthorized-admin");
  }
  return principal;
}
