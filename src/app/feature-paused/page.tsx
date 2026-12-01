// src/app/feature-paused/page.tsx
import type { Metadata } from "next";
import { FeatureDisabledView } from "@/components/common/feature-disabled-view";
import type { FeatureFlagKey } from "@/lib/feature-flags";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Feature Unavailable",
  description: "This feature is temporarily unavailable on Abay Chess.",
  robots: NOINDEX_ROBOTS,
};

function resolveFeature(raw: string | string[] | undefined): FeatureFlagKey {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "puzzles" ? "puzzles" : "tournaments";
}

export default async function FeaturePausedPage(props: {
  searchParams: Promise<{ feature?: string | string[] }>;
}) {
  const params = await props.searchParams;
  return <FeatureDisabledView feature={resolveFeature(params.feature)} />;
}
