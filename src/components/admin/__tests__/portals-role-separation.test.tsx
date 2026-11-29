// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: "user_test_staff" })),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/components/auth/portal-guard", () => ({
  PortalGuard: ({ children }: { children: unknown }) => children,
}));

vi.mock("@/components/portal/admin-portal", () => ({
  AdminPortal: () => null,
  ProtectedAdminPortal: () => null,
}));

vi.mock("@/components/portal/owner-portal", () => ({
  OwnerPortal: () => null,
  ProtectedOwnerPortal: () => null,
}));

describe("Admin & Owner Portal Role Separation", () => {
  it("redirects unauthenticated visitors on /owner to /owner/sign-in and /admin to /admin/sign-in", async () => {
    const { auth } = await import("@clerk/nextjs/server");
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ userId: null });
    const { default: OwnerPage } = await import("../../../app/owner/page");
    await expect(OwnerPage()).rejects.toThrow("NEXT_REDIRECT:/owner/sign-in");

    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ userId: null });
    const { default: AdminPage } = await import("../../../app/admin/page");
    await expect(AdminPage()).rejects.toThrow("NEXT_REDIRECT:/admin/sign-in");
  });

  it("retires legacy obfuscated routes (/yyhnan and /fssmyfkl) via notFound()", async () => {
    const { default: LegacyOwnerPage } = await import("../../../app/(protected)/yyhnan/page");
    const { default: LegacyStaffPage } = await import("../../../app/(protected)/fssmyfkl/page");

    expect(() => LegacyOwnerPage()).toThrow("NEXT_NOT_FOUND");
    expect(() => LegacyStaffPage()).toThrow("NEXT_NOT_FOUND");
  });

  it("isolates Admin and Owner portals from Player nav and player auto-provisioning", () => {
    const srcRoot = path.resolve(__dirname, "../../..");
    const authNav = fs.readFileSync(path.join(srcRoot, "components/nav/auth-nav.tsx"), "utf8");
    const playerSync = fs.readFileSync(path.join(srcRoot, "components/providers/player-sync.tsx"), "utf8");
    const siteHeader = fs.readFileSync(path.join(srcRoot, "components/nav/site-header.tsx"), "utf8");
    const proxy = fs.readFileSync(path.join(srcRoot, "proxy.ts"), "utf8");

    expect(authNav).not.toContain("/yyhnan");
    expect(authNav).not.toContain("Admin Dashboard");
    expect(playerSync).toContain('pathname?.startsWith("/admin")');
    expect(playerSync).toContain('pathname?.startsWith("/owner")');
    expect(siteHeader).toContain('pathname?.startsWith("/admin")');
    expect(siteHeader).toContain('pathname?.startsWith("/owner")');
    expect(proxy).toContain("/admin/sign-in");
    expect(proxy).toContain("/owner/sign-in");
  });

  it("renders signed-in OwnerPage and AdminPage without passing function props across RSC boundary", async () => {
    const { auth } = await import("@clerk/nextjs/server");
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ userId: "user_test_staff" });

    const { default: OwnerPage } = await import("../../../app/owner/page");
    const { default: AdminPage } = await import("../../../app/admin/page");

    const ownerEl = await OwnerPage();
    const adminEl = await AdminPage();

    expect(Object.values((ownerEl.props ?? {}) as Record<string, unknown>).some((v) => typeof v === "function")).toBe(
      false,
    );
    expect(Object.values((adminEl.props ?? {}) as Record<string, unknown>).some((v) => typeof v === "function")).toBe(
      false,
    );
  });
});
