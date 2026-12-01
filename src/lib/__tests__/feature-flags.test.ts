// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { api } from "../../../convex/_generated/api";
import { NAV_LINKS } from "@/components/nav/nav-links";
import { FeatureDisabledView } from "@/components/common/feature-disabled-view";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { as, makeTest, signUp } from "../../../convex/__tests__/harness.setup";

describe("Temporarily disabled features (Tournaments & Puzzles)", () => {
  it("keeps centralized feature flags set to false", () => {
    expect(FEATURE_FLAGS.tournaments).toBe(false);
    expect(FEATURE_FLAGS.puzzles).toBe(false);
    expect(isFeatureEnabled("tournaments")).toBe(false);
    expect(isFeatureEnabled("puzzles")).toBe(false);
  });

  it("omits Tournaments and Puzzles from primary navigation links", () => {
    const hrefs = NAV_LINKS.map((link) => link.href);
    expect(hrefs).not.toContain("/puzzles");
    expect(hrefs).not.toContain("/tournaments");
    expect(hrefs).toContain("/play");
    expect(hrefs).toContain("/leaderboard");
  });

  it("renders temporary-unavailability views for direct route visits", () => {
    const tourneyHtml = renderToStaticMarkup(FeatureDisabledView({ feature: "tournaments" }));
    expect(tourneyHtml).toContain("Tournaments &amp; Arenas — Temporarily Unavailable");
    expect(tourneyHtml).toContain('href="/play"');

    const puzzleHtml = renderToStaticMarkup(FeatureDisabledView({ feature: "puzzles" }));
    expect(puzzleHtml).toContain("Tactical Puzzles — Temporarily Unavailable");
    expect(puzzleHtml).toContain('href="/"');
  });

  it("blocks Puzzle and Tournament Convex queries and mutations while preserving DB records", async () => {
    const t = makeTest();
    const alice = await signUp(t, "ff_alice");

    await t.run(async (ctx) => {
      await ctx.db.insert("puzzles", {
        puzzleId: "preserved_p1",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        moves: ["e2e4"],
        rating: 1200,
        themes: ["opening"],
        title: "Preserved Puzzle",
        description: "Preserved record",
        solutionExplanation: "Control the center.",
      });
    });

    await expect(as(t, alice).query(api.puzzles.listPuzzles, {})).rejects.toThrow("feature-disabled");
    await expect(as(t, alice).query(api.puzzles.getDailyPuzzle, {})).rejects.toThrow("feature-disabled");
    await expect(as(t, alice).query(api.puzzles.getPlayerPuzzleStats, {})).rejects.toThrow("feature-disabled");
    await expect(
      as(t, alice).mutation(api.puzzles.recordAttempt, {
        puzzleId: "preserved_p1",
        solved: true,
        timeTakenMs: 1200,
      }),
    ).rejects.toThrow("feature-disabled");
    await expect(as(t, alice).query(api.tournaments.myTournamentHistoryPaginated, {})).rejects.toThrow(
      "feature-disabled",
    );

    const preserved = await t.run(async (ctx) => {
      return await ctx.db
        .query("puzzles")
        .withIndex("by_puzzleId", (q) => q.eq("puzzleId", "preserved_p1"))
        .first();
    });
    expect(preserved?.title).toBe("Preserved Puzzle");
  });
});
