"use client";
// src/components/landing/landing-stats.tsx
// Displays live online player count, reconciled total played count, and three
// mutually exclusive game-mode statistic cards (Real Money, Free Multiplayer, AI)
// sourced directly from Convex `stats.landing` without fetching raw game rows.
import { Bot, Coins, Users } from "lucide-react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/ui";

export type LandingStatsData = FunctionReturnType<typeof api.stats.landing>;

function formatStatNumber(count: number, capped = false): string {
  const formatted = count.toLocaleString("en-US");
  return capped ? `${formatted}+` : formatted;
}

function Count({ children }: { children: React.ReactNode }) {
  return <span className="tabular font-mono font-semibold text-foreground">{children}</span>;
}

export function LandingStats({
  className,
  initialStats = null,
}: {
  className?: string;
  initialStats?: LandingStatsData | null;
}) {
  const liveStats = useQuery(api.stats.landing, {});
  const stats = liveStats ?? initialStats ?? undefined;

  if (stats === undefined) {
    return (
      <div className={cn("grid gap-3", className)} aria-busy="true" aria-label="Loading match statistics">
        <Skeleton className="h-8 w-64 rounded-full" />
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <Skeleton className="h-[74px] rounded-xl" />
          <Skeleton className="h-[74px] rounded-xl" />
          <Skeleton className="h-[74px] rounded-xl" />
        </div>
      </div>
    );
  }

  const reconciliationParts: string[] = [];
  if (stats.localGames > 0) {
    reconciliationParts.push(
      `${stats.localGames.toLocaleString("en-US")} local pass-and-play`,
    );
  }
  if (stats.unclassifiedGames > 0) {
    reconciliationParts.push(
      `${stats.unclassifiedGames.toLocaleString("en-US")} legacy unclassified`,
    );
  }

  const cards = [
    {
      id: "real-money",
      label: "Real Money Games",
      value: formatStatNumber(stats.realMoneyGames),
      detail: "Staked multiplayer",
      Icon: Coins,
      accentClass: "text-amber-500",
    },
    {
      id: "free-multiplayer",
      label: "Free Games",
      value: formatStatNumber(stats.freeGames),
      detail: "Free multiplayer",
      Icon: Users,
      accentClass: "text-emerald-500",
    },
    {
      id: "ai-games",
      label: "AI Games",
      value: formatStatNumber(stats.aiGames),
      detail: "vs Chess AI",
      Icon: Bot,
      accentClass: "text-primary",
    },
  ] as const;

  return (
    <div className={cn("grid gap-3", className)}>
      <div className="flex items-center">
        <p
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-full border border-border bg-card",
            "px-3 text-[13px] leading-none text-muted-foreground",
          )}
        >
          {stats.playingNow > 0 ? (
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full bg-live motion-safe:animate-pulse"
            />
          ) : null}
          <span>
            <Count>{formatStatNumber(stats.playingNow)}</Count> playing now
          </span>
          <span aria-hidden className="text-muted-foreground">
            ·
          </span>
          <span>
            <Count>{formatStatNumber(stats.gamesPlayed, stats.isCapped)}</Count> games played
          </span>
        </p>
      </div>

      <dl
        aria-label="Games played by category"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        {cards.map(({ id, label, value, detail, Icon, accentClass }) => (
          <div
            key={id}
            data-testid={`landing-stat-${id}`}
            className="flex flex-col justify-between rounded-xl border border-border/80 bg-card/90 px-3.5 py-2.5 shadow-2xs"
          >
            <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Icon aria-hidden className={cn("size-3.5 shrink-0", accentClass)} />
              <span>{label}</span>
            </dt>
            <dd className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-mono text-xl font-semibold tracking-tight text-foreground tabular-nums">
                {value}
              </span>
              <span className="text-[11px] text-muted-foreground truncate">{detail}</span>
            </dd>
          </div>
        ))}
      </dl>

      {reconciliationParts.length > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          Total also includes {reconciliationParts.join(" · ")}.
        </p>
      ) : null}
    </div>
  );
}
