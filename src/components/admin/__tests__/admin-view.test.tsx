// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(() => vi.fn()),
  useConvexAuth: vi.fn(() => ({ isAuthenticated: true, isLoading: false })),
}));

vi.mock("@clerk/nextjs", () => ({
  useClerk: vi.fn(() => ({ signOut: vi.fn() })),
  UserButton: () => <div data-testid="clerk-user-button" />,
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({
    src,
    alt,
    priority: _priority,
    fill: _fill,
    ...props
  }: {
    src: string;
    alt: string;
    priority?: boolean;
    fill?: boolean;
  }) => {
    void _priority;
    void _fill;
    return <img src={src} alt={alt} {...props} />;
  },
}));

import { AdminPortal } from "@/components/portal/admin-portal";
import { OwnerPortal } from "@/components/portal/owner-portal";
import { useQuery } from "convex/react";

const mockUseQuery = useQuery as unknown as ReturnType<typeof vi.fn>;

describe("Dedicated Admin & Owner Portals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue(undefined);
  });

  it("renders AdminPortal without any player links or university concepts", () => {
    const html = renderToStaticMarkup(
      <AdminPortal
        session={{
          clerkId: "user_admin_1",
          email: "ops@abaychess.com",
          displayName: "Ops Admin",
          role: "staff_admin",
          permissions: ["approve_tier2_deposits"],
          hasPlayerProfile: false,
        }}
      />,
    );

    expect(html).toContain("Abay Chess Admin");
    expect(html).toContain("Operations Console");
    expect(html).toContain("Operations Overview");
    expect(html).toContain("Finance Operations");
    expect(html).not.toContain("Player View");
    expect(html).not.toContain("/owner");
    expect(html).not.toContain("University");
    expect(html).not.toContain("Campus");
  });

  it("renders OwnerPortal with executive sections and zero player links", () => {
    const html = renderToStaticMarkup(
      <OwnerPortal
        session={{
          clerkId: "user_owner_1",
          email: "owner@abaychess.com",
          displayName: "Platform Owner",
          role: "owner",
          permissions: ["*"],
          hasPlayerProfile: false,
        }}
      />,
    );

    expect(html).toContain("Abay Chess Owner");
    expect(html).toContain("Solvency &amp; Treasury");
    expect(html).toContain("Owner Payouts &amp; GL");
    expect(html).toContain("Staff &amp; Admin Access");
    expect(html).toContain("Channels &amp; Tariffs");
    expect(html).toContain("Governance &amp; Policies");
    expect(html).not.toContain("Player View");
    expect(html).not.toContain("University");
  });
});
