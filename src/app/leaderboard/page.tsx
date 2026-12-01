import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LeaderboardTable } from "@/components/leaderboard/leaderboard-table";
import { JsonLd, buildBreadcrumbSchema } from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { Section } from "@/components/ui-kit/section";
import { LEADERBOARD_SIZE } from "@/lib/constants";
import { fetchPublicConvexQuery } from "@/lib/public-convex";
import { buildPublicMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = buildPublicMetadata({
  title: "Grandmaster Chess Leaderboard & Live Ratings",
  description: `View the top ${LEADERBOARD_SIZE} rated players on Abay Chess across Overall, vs Humans, and vs AI rating pools, updating live as matches conclude.`,
  path: "/leaderboard",
  keywords: [
    "chess leaderboard",
    "chess elo rankings",
    "Abay Chess top players",
    "online chess ratings",
  ],
});

/** Public (§G) — `leaderboard.top` needs no identity. */
export default async function LeaderboardPage() {
  const [initialAllPage, initialAllPodium] = await Promise.all([
    fetchPublicConvexQuery(api.leaderboard.topPaginated, {
      filter: "all",
      page: 1,
      pageSize: 10,
    }),
    fetchPublicConvexQuery(api.leaderboard.top, {
      filter: "all",
      limit: 3,
    }),
  ]);

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Leaderboard", path: "/leaderboard" },
        ])}
      />

      <Section width="app" padding="md" className="flex-1 pt-6 sm:pt-10 pb-12 sm:pb-16">
        <header className="mb-6 sm:mb-8 space-y-2">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-500 text-[11px] font-bold tracking-wide">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>LIVE STANDINGS</span>
            </div>
            <span className="text-[11px] text-muted-foreground">• Top {LEADERBOARD_SIZE} Rated</span>
          </div>

          <Display level={3} as="h1" className="text-2xl sm:text-4xl font-black tracking-tight">
            Grandmaster Leaderboard
          </Display>

          <p className="max-w-prose text-xs sm:text-[14px] text-muted-foreground leading-relaxed">
            Real-time global chess rankings across competitive Abay Chess game modes. Ratings
            calculate server-side the instant each checkmate, timeout, draw, or resignation is confirmed.
          </p>
        </header>

        <LeaderboardTable
          initialAllPage={initialAllPage}
          initialAllPodium={initialAllPodium}
        />

        <div className="mt-10 rounded-2xl border border-border/80 bg-card/60 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">
              Separate ratings for human matches and AI training
            </h2>
            <p className="text-xs text-muted-foreground max-w-xl">
              Your vs-Humans Elo and vs-AI Elo update independently, while local pass-and-play and
              take-back games never alter competitive ratings.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <Link
              href="/online-chess"
              prefetch={false}
              className="inline-flex items-center gap-1 text-primary hover:underline underline-offset-4"
            >
              <span>How matchmaking works</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/ai-chess"
              prefetch={false}
              className="inline-flex items-center gap-1 text-primary hover:underline underline-offset-4"
            >
              <span>Compare AI levels</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </Section>

      <LandingFooter />
    </div>
  );
}
