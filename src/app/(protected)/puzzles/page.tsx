// src/app/(protected)/puzzles/page.tsx
import type { Metadata } from "next";
import { FeatureDisabledView } from "@/components/common/feature-disabled-view";
import { PuzzlesView } from "@/components/puzzles/puzzles-view";
import { Section } from "@/components/ui-kit";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  if (!isFeatureEnabled("puzzles")) {
    return {
      title: "Feature Unavailable",
      description: "This feature is currently unavailable on Abay Chess.",
      robots: NOINDEX_ROBOTS,
    };
  }
  return {
    title: "Tactical Puzzles Trainer",
    description: "Solve daily tactical chess puzzles and review motifs.",
    robots: NOINDEX_ROBOTS,
  };
}

export default function PuzzlesPage() {
  if (!isFeatureEnabled("puzzles")) {
    return <FeatureDisabledView feature="puzzles" />;
  }

  return (
    <Section width="app" padding="md" className="pt-6 sm:pt-8">
      <PuzzlesView />
    </Section>
  );
}
