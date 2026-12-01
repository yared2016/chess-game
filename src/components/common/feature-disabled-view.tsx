import Link from "next/link";
import { PauseCircle, Swords, Home } from "lucide-react";
import { Section } from "@/components/ui-kit/section";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/ui";
import type { FeatureFlagKey } from "@/lib/feature-flags";

const FEATURE_META: Record<
  FeatureFlagKey,
  { title: string; subtitle: string; badge: string }
> = {
  tournaments: {
    title: "Tournaments & Arenas",
    subtitle:
      "Tournaments & Arenas are temporarily unavailable while we focus on core multiplayer and cash match stability. Your past tournament records and standings remain safely preserved.",
    badge: "Temporarily Paused",
  },
  puzzles: {
    title: "Tactical Puzzles",
    subtitle:
      "Tactical Puzzles are temporarily unavailable while we upgrade training workflows. Your puzzle rating, streaks, and progress remain safely preserved.",
    badge: "Temporarily Paused",
  },
};

export function FeatureDisabledView({ feature }: { feature: FeatureFlagKey }) {
  const meta = FEATURE_META[feature];

  return (
    <Section width="app" padding="md" className="py-10 sm:py-16">
      <div className="mx-auto max-w-xl rounded-3xl border border-border/80 bg-card p-6 sm:p-10 text-center shadow-sm space-y-5">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-500">
          <PauseCircle className="size-7" aria-hidden />
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            {meta.badge}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {meta.title} — Temporarily Unavailable
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/play"
            prefetch={false}
            className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto gap-2")}
          >
            <Swords className="size-4" aria-hidden />
            Back to Play
          </Link>
          <Link
            href="/"
            prefetch={false}
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "w-full sm:w-auto gap-2",
            )}
          >
            <Home className="size-4" aria-hidden />
            Return Home
          </Link>
        </div>
      </div>
    </Section>
  );
}
