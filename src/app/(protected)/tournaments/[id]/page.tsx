// src/app/(protected)/tournaments/[id]/page.tsx
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FeatureDisabledView } from "@/components/common/feature-disabled-view";
import { TournamentArenaView } from "@/components/tournaments/tournament-arena-view";
import { Section } from "@/components/ui-kit";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import type { Id } from "../../../../../convex/_generated/dataModel";

export async function generateMetadata(): Promise<Metadata> {
  if (!isFeatureEnabled("tournaments")) {
    return {
      title: "Feature Unavailable",
      description: "This feature is currently unavailable on Abay Chess.",
      robots: NOINDEX_ROBOTS,
    };
  }
  return {
    title: "Tournament Arena",
    description: "Live tournament arena room with pairings and standings.",
    robots: NOINDEX_ROBOTS,
  };
}

function looksLikeConvexId(value: string): boolean {
  return /^[a-z0-9_-]{16,64}$/i.test(value);
}

export default async function TournamentDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  if (!isFeatureEnabled("tournaments")) {
    return <FeatureDisabledView feature="tournaments" />;
  }

  const { id } = await props.params;
  if (!looksLikeConvexId(id)) notFound();

  return (
    <Section width="app" padding="md" className="pt-6 sm:pt-8">
      <TournamentArenaView tournamentId={id as Id<"tournaments">} />
    </Section>
  );
}
