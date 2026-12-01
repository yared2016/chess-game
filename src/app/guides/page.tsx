import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, buildBreadcrumbSchema } from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { Section } from "@/components/ui-kit/section";
import { GUIDE_ARTICLES, GUIDE_CLUSTERS, type GuideClusterId } from "@/lib/guides";
import { buildPublicMetadata } from "@/lib/seo";
import { cn, focusRing } from "@/lib/ui";

export const metadata: Metadata = buildPublicMetadata({
  title: "Chess Guides, Rules & AI Training Resources",
  description:
    "Explore practical Abay Chess guides covering how to play chess online, improving against Stockfish AI opponents, official beginner rules, opening principles, and Ethiopian chess.",
  path: "/guides",
  keywords: [
    "chess guides",
    "how to play chess online",
    "chess rules for beginners",
    "chess opening principles",
    "chess ai training",
  ],
});

const CLUSTER_ORDER: GuideClusterId[] = [
  "online-chess",
  "chess-ai",
  "chess-learning",
  "ethiopian-chess",
];

export default function GuidesHubPage() {
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Chess Guides", path: "/guides" },
        ])}
      />

      <Section width="app" padding="md" className="flex-1 pt-8 sm:pt-12 pb-14">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Chess Guides" },
          ]}
        />

        <header className="space-y-4 pb-10 border-b border-border/70 max-w-3xl">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            <BookOpen className="size-3.5" aria-hidden />
            <span>Abay Chess Learning Center</span>
          </p>
          <Display level={1} className="text-[2.25rem] leading-[1.05] sm:text-[3.25rem]">
            Chess guides, rules &amp; <em>practical</em> strategy.
          </Display>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Clear, accurate explanations for new and improving chess players — from mastering
            matchmaking clocks and AI feedback to understanding special rules, opening principles,
            and Ethiopian chess traditions.
          </p>
        </header>

        <div className="space-y-12 py-10">
          {CLUSTER_ORDER.map((clusterId) => {
            const cluster = GUIDE_CLUSTERS[clusterId];
            const articles = GUIDE_ARTICLES.filter((a) => a.cluster === clusterId);
            if (articles.length === 0) return null;

            return (
              <section key={clusterId} aria-labelledby={`cluster-${clusterId}`} className="space-y-5">
                <div className="space-y-1">
                  <h2 id={`cluster-${clusterId}`} className="font-display text-2xl text-foreground">
                    {cluster.label}
                  </h2>
                  <p className="text-sm text-muted-foreground">{cluster.description}</p>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {articles.map((article) => (
                    <Link
                      key={article.slug}
                      href={`/guides/${article.slug}`}
                      className={cn(
                        "group flex flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/50 hover:bg-card/80",
                        focusRing,
                      )}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span className="font-semibold uppercase tracking-wider text-primary">
                            {article.clusterLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" aria-hidden />
                            {article.readingTime}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                          {article.title}
                        </h3>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {article.summary}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-border/60 flex items-center justify-between text-xs font-semibold text-primary">
                        <span>Read full guide</span>
                        <ArrowRight
                          className="size-4 transition-transform group-hover:translate-x-1"
                          aria-hidden
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Cross-Links to Platform Features */}
        <section className="rounded-2xl border border-border bg-card/70 p-6 grid gap-4 sm:grid-cols-3">
          <Link
            href="/online-chess"
            className={cn("rounded-xl border border-border/80 bg-background/60 p-4 hover:border-primary/40 transition-colors", focusRing)}
          >
            <h2 className="text-sm font-bold text-foreground">Online Multiplayer Chess</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Rated matchmaking, direct friend challenges, and five 3D rooms.
            </p>
          </Link>
          <Link
            href="/ai-chess"
            className={cn("rounded-xl border border-border/80 bg-background/60 p-4 hover:border-primary/40 transition-colors", focusRing)}
          >
            <h2 className="text-sm font-bold text-foreground">Play Against AI</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Five Stockfish opponents from 800 to 2300 Elo with move explanations.
            </p>
          </Link>
          <Link
            href="/ethiopia"
            className={cn("rounded-xl border border-border/80 bg-background/60 p-4 hover:border-primary/40 transition-colors", focusRing)}
          >
            <h2 className="text-sm font-bold text-foreground">Abay Chess Ethiopia</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Free browser play plus optional ETB support via Telebirr and CBE.
            </p>
          </Link>
        </section>
      </Section>

      <LandingFooter />
    </div>
  );
}
