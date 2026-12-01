import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api } from "../_generated/api";
import { as, makeTest, signUp } from "./harness.setup";

describe("Admin & Owner Non-Player Role Separation", () => {
  const prevOwnerEmail = process.env.OWNER_EMAIL;
  const prevOwnerEmails = process.env.OWNER_EMAILS;
  const prevOwnerClerk = process.env.OWNER_CLERK_ID;
  const prevAdminClerk = process.env.ADMIN_CLERK_ID;

  beforeEach(() => {
    process.env.OWNER_EMAIL = "owner@abaychess-test.local";
    delete process.env.OWNER_EMAILS;
    delete process.env.OWNER_CLERK_ID;
    delete process.env.ADMIN_CLERK_ID;
  });

  afterEach(() => {
    if (prevOwnerEmail === undefined) delete process.env.OWNER_EMAIL;
    else process.env.OWNER_EMAIL = prevOwnerEmail;
    if (prevOwnerEmails === undefined) delete process.env.OWNER_EMAILS;
    else process.env.OWNER_EMAILS = prevOwnerEmails;
    if (prevOwnerClerk === undefined) delete process.env.OWNER_CLERK_ID;
    else process.env.OWNER_CLERK_ID = prevOwnerClerk;
    if (prevAdminClerk === undefined) delete process.env.ADMIN_CLERK_ID;
    else process.env.ADMIN_CLERK_ID = prevAdminClerk;
  });

  test("Owner bootstraps without a players row and cannot become a player", async () => {
    const t = makeTest();
    const ownerIdentity = {
      subject: "user_owner_dedicated",
      email: "owner@abaychess-test.local",
      name: "Platform Owner",
    };

    const boot = await t.withIdentity(ownerIdentity).mutation(api.staff.ensureOwnerBootstrap, {});
    expect(boot.ok).toBe(true);
    expect(boot.role).toBe("owner");

    const session = await t.withIdentity(ownerIdentity).query(api.staff.getPortalSession, {});
    expect(session.role).toBe("owner");
    expect(session.hasPlayerProfile).toBe(false);

    // Owner cannot create a player row or invoke player-only actions
    await expect(t.withIdentity(ownerIdentity).mutation(api.players.ensurePlayer, {})).rejects.toThrow(
      "staff-account-cannot-be-player",
    );

    const kpis = await t.withIdentity(ownerIdentity).query(api.admin.getPlatformKpis, {});
    expect(kpis).toBeDefined();

    const gov = await t.withIdentity(ownerIdentity).query(api.staff.getGovernanceOverview, {});
    expect(gov.systemConfig?.ownerIdentity).toBe("user_owner_dedicated");
  });

  test("Owner adds Staff Admin without a player profile; Staff Admin is isolated and PII unmask logs view_pii", async () => {
    const t = makeTest();
    const ownerIdentity = {
      subject: "user_owner_dedicated",
      email: "owner@abaychess-test.local",
      name: "Platform Owner",
    };
    const staffIdentity = {
      subject: "user_staff_ops_1",
      email: "ops@abaychess.com",
      name: "Ops Admin",
    };

    await t.withIdentity(ownerIdentity).mutation(api.staff.ensureOwnerBootstrap, {});
    await t.withIdentity(ownerIdentity).mutation(api.staff.upsertStaffAccount, {
      clerkId: staffIdentity.subject,
      email: staffIdentity.email,
      displayName: "Ops Admin",
      permissions: ["approve_tier2_deposits", "manage_feedback"],
      isActive: true,
    });

    const staffSession = await t.withIdentity(staffIdentity).query(api.staff.getPortalSession, {});
    expect(staffSession.role).toBe("staff_admin");
    expect(staffSession.hasPlayerProfile).toBe(false);
    expect(staffSession.permissions).toContain("approve_tier2_deposits");

    // Staff Admin cannot become a player
    await expect(t.withIdentity(staffIdentity).mutation(api.players.ensurePlayer, {})).rejects.toThrow(
      "staff-account-cannot-be-player",
    );

    // Staff Admin can access admin queries and record view_pii audit log, but is blocked from Owner governance
    const kpis = await t.withIdentity(staffIdentity).query(api.admin.getPlatformKpis, {});
    expect(kpis).toBeDefined();
    await t.withIdentity(staffIdentity).mutation(api.staff.logPiiAccess, {
      unmask: true,
      context: "Audit test reveal",
    });

    const piiAuditLogs = await t.run(async (ctx) => ctx.db.query("financialAuditLogs").collect());
    expect(piiAuditLogs.some((l) => l.action === "view_pii" && l.adminClerkId === staffIdentity.subject)).toBe(
      true,
    );

    await expect(t.withIdentity(staffIdentity).query(api.staff.getGovernanceOverview, {})).rejects.toThrow(
      "unauthorized-owner",
    );
  });

  test("Existing Player cannot access Admin or Owner portals and legacy hardcoded identities have no privilege", async () => {
    const t = makeTest();
    const ownerIdentity = {
      subject: "user_owner_dedicated",
      email: "owner@abaychess-test.local",
      name: "Platform Owner",
    };
    const alice = await signUp(t, "alice");

    const session = await as(t, alice).query(api.staff.getPortalSession, {});
    expect(session.role).toBe("player");
    expect(session.hasPlayerProfile).toBe(true);

    await expect(as(t, alice).query(api.admin.getPlatformKpis, {})).rejects.toThrow("unauthorized-admin");
    await expect(as(t, alice).query(api.staff.getGovernanceOverview, {})).rejects.toThrow("unauthorized-owner");
    await expect(as(t, alice).mutation(api.staff.logPiiAccess, { unmask: true })).rejects.toThrow(
      "unauthorized-admin",
    );

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.staff.upsertStaffAccount, {
        clerkId: alice.identity.subject,
        displayName: "Alice",
        permissions: ["manage_feedback"],
        isActive: true,
      }),
    ).rejects.toThrow("existing-player-cannot-be-staff");

    // Gate A4 regression: legacy hardcoded personal email / Clerk ID no longer confer automatic authority
    const unconfiguredIdentity = {
      subject: "user_3JfrI7CJEW9GIMo1UsEAvK9M0Ki",
      email: "yaredusk0@gmail.com",
      name: "Legacy Removed",
    };
    const legacySession = await t.withIdentity(unconfiguredIdentity).query(api.staff.getPortalSession, {});
    expect(legacySession.role).toBe("unregistered");
    await expect(
      t.withIdentity(unconfiguredIdentity).query(api.admin.getPlatformKpis, {}),
    ).rejects.toThrow("unauthorized-admin");
  });

  test("Non-player Admin approves manual deposit cleanly without a player ID", async () => {
    const t = makeTest();
    const staffIdentity = {
      subject: "user_staff_finance",
      email: "finance@abaychess.com",
      name: "Finance Officer",
    };
    const ownerIdentity = {
      subject: "user_owner_dedicated",
      email: "owner@abaychess-test.local",
      name: "Platform Owner",
    };
    const bob = await signUp(t, "bob_depositor");

    await t.withIdentity(ownerIdentity).mutation(api.staff.ensureOwnerBootstrap, {});
    await t.withIdentity(ownerIdentity).mutation(api.staff.upsertStaffAccount, {
      clerkId: staffIdentity.subject,
      email: staffIdentity.email,
      displayName: "Finance Officer",
      permissions: ["approve_tier2_deposits", "review_withdrawals"],
      isActive: true,
    });

    const depositId = await t.run(async (ctx) => {
      const now = Date.now();
      const walletId = await ctx.db.insert("wallets", {
        userId: bob.id,
        availableBalance: 0,
        lockedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalWon: 0,
        totalLost: 0,
        createdAt: now,
        updatedAt: now,
      });
      return await ctx.db.insert("deposits", {
        userId: bob.id,
        walletId,
        amount: 100,
        code: "ABAY-TEST1",
        status: "pending_review",
        createdAt: now,
      });
    });

    await t.withIdentity(staffIdentity).mutation(api.deposits.approve, {
      depositId,
      verificationNote: "Verified receipt",
    });

    const adminDeps = await t.withIdentity(staffIdentity).query(api.deposits.listAdminDeposits, {
      status: "approved",
    });
    expect(adminDeps).toHaveLength(1);
    expect(adminDeps[0].reviewedByClerkId).toBe(staffIdentity.subject);
    expect(adminDeps[0].reviewerName).toBe("Finance Officer");
  });
});
