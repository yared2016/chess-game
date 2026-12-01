// src/app/(protected)/tournaments/page.tsx
import type { Metadata } from "next";
import { FeatureDisabledView } from "@/components/common/feature-disabled-view";
import { TournamentList } from "@/components/tournaments/tournament-list";
import { Section } from "@/components/ui-kit";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  if (!isFeatureEnabled("tournaments")) {
    return {
      title: "Feature Unavailable",
      description: "This feature is currently unavailable on Abay Chess.",
      robots: NOINDEX_ROBOTS,
    };
  }
  return {
    title: "Tournaments & Arenas",
    description: "Competitive chess arenas and standings.",
    robots: NOINDEX_ROBOTS,
  };
}

export default function TournamentsPage() {
  if (!isFeatureEnabled("tournaments")) {
    return <FeatureDisabledView feature="tournaments" />;
  }

  return (
    <Section width="app" padding="md" className="pt-6 sm:pt-8">
      <TournamentList />
    </Section>
  );
}
