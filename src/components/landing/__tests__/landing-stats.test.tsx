// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  stats: undefined as
    | {
        playingNow: number;
        gamesPlayed: number;
        realMoneyGames: number;
        freeGames: number;
        aiGames: number;
        localGames: number;
        unclassifiedGames: number;
        isCapped: boolean;
      }
    | undefined,
}));

vi.mock("convex/react", () => ({
  useQuery: () => state.stats,
}));

import { LandingStats } from "../landing-stats";

describe("LandingStats", () => {
  beforeEach(() => {
    state.stats = undefined;
  });

  it("renders a loading skeleton while stats are pending", () => {
    const html = renderToStaticMarkup(<LandingStats />);
    expect(html).toContain('aria-busy="true"');
  });

  it("renders the three separated game statistic cards cleanly", () => {
    state.stats = {
      playingNow: 3,
      gamesPlayed: 131,
      realMoneyGames: 58,
      freeGames: 15,
      aiGames: 54,
      localGames: 4,
      unclassifiedGames: 0,
      isCapped: false,
    };

    const html = renderToStaticMarkup(<LandingStats />);
    expect(html).toContain("3</span> playing now");
    expect(html).toContain("131</span> games played");
    expect(html).toContain("Real Money Games");
    expect(html).toContain(">58<");
    expect(html).toContain("Free Games");
    expect(html).toContain(">15<");
    expect(html).toContain("AI Games");
    expect(html).toContain(">54<");
    expect(html).toContain("4 local pass-and-play");
  });

  it("hides reconciliation note when all games belong to the three headline buckets", () => {
    state.stats = {
      playingNow: 0,
      gamesPlayed: 40,
      realMoneyGames: 10,
      freeGames: 20,
      aiGames: 10,
      localGames: 0,
      unclassifiedGames: 0,
      isCapped: false,
    };

    const html = renderToStaticMarkup(<LandingStats />);
    expect(html).not.toContain("local pass-and-play");
    expect(html).not.toContain("legacy unclassified");
  });
});
