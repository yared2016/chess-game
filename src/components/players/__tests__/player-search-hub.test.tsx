// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authenticated: true,
  searchResults: [
    {
      _id: "p1",
      username: "kasparov_et",
      displayName: "Garry Kasparov",
      avatarUrl: "https://example.com/avatar1.png",
      rating: 1850,
      ratingHuman: 1850,
      isOnline: true,
      lastSeen: Date.now(),
    },
    {
      _id: "p2",
      username: "judit_p",
      displayName: "Judit Polgar",
      avatarUrl: "https://example.com/avatar2.png",
      rating: 1900,
      ratingHuman: 1900,
      isOnline: false,
      lastSeen: Date.now() - 1000 * 60 * 30,
    },
  ],
}));

import { getFunctionName } from "convex/server";

vi.mock("convex/react", () => ({
  useConvexAuth: () => ({ isAuthenticated: state.authenticated }),
  useQuery: (queryKey: unknown, args: unknown) => {
    if (args === "skip" || queryKey === "skip") return undefined;
    try {
      const name = getFunctionName(queryKey as Parameters<typeof getFunctionName>[0]);
      if (name === "discovery:searchPlayersPaginated") {
        const items = state.searchResults;
        return {
          items,
          page: 1,
          pageSize: 10,
          totalCount: items.length,
          totalPages: Math.max(1, Math.ceil(items.length / 10)),
          hasPrevious: false,
          hasNext: false,
          continueCursor: null,
          isDone: true,
        };
      }
      if (name === "discovery:searchPlayers") return state.searchResults;
    } catch {}
    return null;
  },
  useMutation: () => vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/players",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open?: boolean; children?: React.ReactNode }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children?: React.ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children?: React.ReactNode }) => <p>{children}</p>,
}));

const { PlayerSearchHub } = await import("../player-search-hub");

describe("PlayerSearchHub", () => {
  beforeEach(() => {
    state.searchResults = [
      {
        _id: "p1",
        username: "kasparov_et",
        displayName: "Garry Kasparov",
        avatarUrl: "https://example.com/avatar1.png",
        rating: 1850,
        ratingHuman: 1850,
        isOnline: true,
        lastSeen: Date.now(),
      },
      {
        _id: "p2",
        username: "judit_p",
        displayName: "Judit Polgar",
        avatarUrl: "https://example.com/avatar2.png",
        rating: 1900,
        ratingHuman: 1900,
        isOnline: false,
        lastSeen: Date.now() - 1000 * 60 * 30,
      },
    ];
  });

  it("renders search input, filter controls, and player directory cards", () => {
    const html = renderToStaticMarkup(<PlayerSearchHub />);
    expect(html).toContain("Player Directory");
    expect(html).toContain("Search players by username or display name...");
    expect(html).toContain("Online Now");

    // Match player cards
    expect(html).toContain("Garry Kasparov");
    expect(html).toContain("@kasparov_et");
    expect(html).toContain("1850");

    expect(html).toContain("Judit Polgar");
    expect(html).toContain("@judit_p");
    expect(html).toContain("1900");

    // No campus/university or player type UI
    expect(html.toLowerCase()).not.toContain("university");
    expect(html.toLowerCase()).not.toContain("campus");
    expect(html.toLowerCase()).not.toContain("player type");
  });

  it("renders empty state when no matching players are found", () => {
    state.searchResults = [];
    const html = renderToStaticMarkup(<PlayerSearchHub />);
    expect(html).toContain("No players found matching your criteria");
  });
});
