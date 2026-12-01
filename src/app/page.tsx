import type { Metadata } from "next";
import { api } from "../../convex/_generated/api";
import { Hero } from "@/components/landing/hero";
import { HeroBodyFlag } from "@/components/landing/hero-body-flag";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LiveNow } from "@/components/landing/live-now";
import { OpponentRoster } from "@/components/landing/opponent-roster";
import { PlatformOverview } from "@/components/landing/platform-overview";
import { WaysToSit } from "@/components/landing/ways-to-sit";
import {
  JsonLd,
  buildOrganizationSchema,
  buildWebApplicationSchema,
  buildWebSiteSchema,
} from "@/components/seo/json-ld";
import { fetchPublicConvexQuery } from "@/lib/public-convex";
import { buildPublicMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = buildPublicMetadata({
  absoluteTitle: "Play Chess Online — 3D Multiplayer & AI Opponents | Abay Chess",
  description:
    "Play chess online in physically lit 3D rooms or crisp 2D. Compete in free and ETB-staked multiplayer matches, challenge five Stockfish AI opponents with commentary, or play pass-and-play.",
  path: "/",
  keywords: [
    "play chess online",
    "3d chess online",
    "online multiplayer chess",
    "chess ai opponent",
    "online chess ethiopia",
    "Abay Chess",
  ],
});

export default async function HomePage() {
  const [initialStats, initialLiveGames, initialTopPlayers] = await Promise.all([
    fetchPublicConvexQuery(api.stats.landing, {}),
    fetchPublicConvexQuery(api.games.listLive, { limit: 6 }),
    fetchPublicConvexQuery(api.leaderboard.top, { filter: "all", limit: 5 }),
  ]);

  return (
    // 15px base on marketing pages (§1.2). `landing-page` carries the browser
    // surfaces this screen themes for itself — caret, selection, scrollbars —
    // from src/components/landing/landing.css.
    <div className="landing-page flex flex-col text-[15px]">
      <JsonLd
        data={[
          buildOrganizationSchema(),
          buildWebSiteSchema(),
          buildWebApplicationSchema(),
        ]}
      />
      <HeroBodyFlag />
      <Hero initialStats={initialStats} />
      <WaysToSit />
      <OpponentRoster />
      <PlatformOverview />
      <LiveNow
        initialGames={initialLiveGames}
        initialTopPlayers={initialTopPlayers}
      />
      <LandingFooter />
    </div>
  );
}
