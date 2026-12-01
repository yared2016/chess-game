import Link from "next/link";
import { ArrowRight, BookOpen, Globe2, ShieldCheck, Sparkles } from "lucide-react";
import { Display } from "@/components/ui-kit/display";
import { Section } from "@/components/ui-kit/section";
import { GUIDE_ARTICLES } from "@/lib/guides";
import { cn, focusRing } from "@/lib/ui";

const PILLARS = [
  {
    icon: Sparkles,
    title: "3D rooms with instant 2D fallback",
    description:
      "Play in five physically lit environments — Classic Study, Space, Park, Neon Arcade, and Minimal White — or switch immediately to a crisp 2D board on any phone or desktop.",
    href: "/online-chess",
    linkLabel: "Explore 3D & 2D multiplayer",
  },
  {
    icon: ShieldCheck,
    title: "Free play & transparent ETB matches",
    description:
      "Every AI game, local pass-and-play match, and casual online queue is free. Eligible adults (18+) can also compete in optional Ethiopian Birr (ETB) matches with Telebirr and CBE support.",
    href: "/ethiopia",
    linkLabel: "Abay Chess in Ethiopia & ETB rules",
  },
  {
    icon: Globe2,
    title: "Server-validated rules & ratings",
    description:
      "Legal chess rules, Fischer clocks, PGN export, and live overall, human, and AI Elo ratings are enforced server-side with active fair-play monitoring.",
    href: "/leaderboard",
    linkLabel: "Browse the live leaderboard",
  },
];

export function PlatformOverview() {
  const featuredGuides = GUIDE_ARTICLES.slice(0, 4);

  return (
    <Section id="why-abay-chess" padding="none" className="scroll-mt-20 py-8 sm:py-12 border-t border-border/60">
      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5 space-y-4">
          <Display level={3} as="h2">
            Built for serious chess, designed like a club room.
          </Display>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Abay Chess brings together browser-native 3D chess, Stockfish-backed AI commentary,
            and Ethiopian Birr (ETB) multiplayer infrastructure so international and Ethiopian
            players can play, learn, and compete in one place.
          </p>
          <div className="pt-1 flex flex-wrap gap-3">
            <Link
              href="/guides"
              prefetch={false}
              className={cn(
                "inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4",
                focusRing,
              )}
            >
              <BookOpen className="size-4" aria-hidden />
              <span>Read chess guides &amp; rules</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7 grid gap-4 sm:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.href}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4.5" aria-hidden />
                  </span>
                  <h3 className="text-base font-bold text-foreground">{pillar.title}</h3>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    {pillar.description}
                  </p>
                </div>
                <Link
                  href={pillar.href}
                  prefetch={false}
                  className={cn(
                    "mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4",
                    focusRing,
                  )}
                >
                  <span>{pillar.linkLabel}</span>
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {/* Editorial Guides Strip */}
      <div className="mt-10 rounded-2xl border border-border/80 bg-card/60 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4 border-b border-border/60">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Chess Guides &amp; Community Resources
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Practical tutorials covering online matchmaking, AI training, chess rules, and Ethiopian chess.
            </p>
          </div>
          <Link
            href="/guides"
            prefetch={false}
            className={cn(
              "inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4",
              focusRing,
            )}
          >
            <span>View all guides</span>
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredGuides.map((guide) => (
            <li key={guide.slug} className="min-w-0">
              <Link
                href={`/guides/${guide.slug}`}
                prefetch={false}
                className={cn(
                  "group block rounded-xl border border-border/70 bg-background/60 p-4 h-full transition-colors hover:border-primary/40 hover:bg-card",
                  focusRing,
                )}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {guide.clusterLabel}
                </span>
                <h4 className="mt-1.5 text-sm font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                  {guide.title}
                </h4>
                <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
                  {guide.summary}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
