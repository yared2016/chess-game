// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(() => undefined),
  useMutation: vi.fn(() => vi.fn()),
  useConvexAuth: vi.fn(() => ({ isAuthenticated: false, isLoading: false })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    prefetch: _prefetch,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));

vi.mock("@/components/board3d/board-3d-loader", () => ({
  preloadBoard3D: vi.fn(async () => undefined),
}));

import PlayPage from "../../../app/(protected)/play/page";
import PuzzlesPage from "../../../app/(protected)/puzzles/page";
import TournamentsPage from "../../../app/(protected)/tournaments/page";
import { ModePicker } from "@/components/play/mode-picker";
import { DirectChallengeSeatView, MatchSeatView } from "@/components/play/find-match-panel";

describe("/play and website app-frame layout alignment", () => {
  it("wraps PlayPage in the app Section container matching SiteHeader bounds", () => {
    const html = renderToStaticMarkup(<PlayPage />);

    // Section width="app" applies max-w-[75rem] mx-auto px-4 sm:px-6
    expect(html).toContain("max-w-[75rem]");
    expect(html).toContain("px-4 sm:px-6");
    expect(html).toContain("Take a seat.");
  });

  it("renders MatchSeatView controls outside the description <p> so cards fill full width", () => {
    const html = renderToStaticMarkup(
      <MatchSeatView
        myRating={1200}
        onFind={vi.fn()}
        selectedTimeControlKey="blitz_5_0"
        onTimeControlChange={vi.fn()}
        selectedStake={0}
        onStakeChange={vi.fn()}
      />,
    );

    const pMatches = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)];
    for (const match of pMatches) {
      expect(match[1]).not.toContain("<div");
    }
    expect(html).toContain("Time Control");
    expect(html).toContain("Select ETB Match Stake");
  });

  it("renders DirectChallengeSeatView search and controls outside <p>", () => {
    const html = renderToStaticMarkup(
      <DirectChallengeSeatView onChallengeAccepted={vi.fn()} />,
    );

    const pMatches = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)];
    for (const match of pMatches) {
      expect(match[1]).not.toContain("<div");
    }
    expect(html).toContain("Direct Player Challenge");
  });

  it("avoids duplicate #at-the-boards id inside ModePicker", () => {
    const html = renderToStaticMarkup(<ModePicker />);
    const matches = html.match(/id="at-the-boards"/g) ?? [];
    expect(matches).toHaveLength(1);
    expect(html).toContain('id="at-the-boards-heading"');
  });

  it("keeps Puzzles and Tournaments aligned to the same app max-w-[75rem] width", () => {
    const puzzlesHtml = renderToStaticMarkup(<PuzzlesPage />);
    const tournamentsHtml = renderToStaticMarkup(<TournamentsPage />);

    expect(puzzlesHtml).toContain("max-w-[75rem]");
    expect(puzzlesHtml).not.toContain("max-w-6xl mx-auto");
    expect(tournamentsHtml).toContain("max-w-[75rem]");
    expect(tournamentsHtml).not.toContain("max-w-6xl mx-auto");
  });
});
