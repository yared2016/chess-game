import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bot, Cpu, FileSpreadsheet, Lightbulb, RotateCcw } from "lucide-react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { SAMPLE_LINE } from "@/components/landing/sample-lines";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildWebApplicationSchema,
} from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { Section } from "@/components/ui-kit/section";
import { buttonVariants } from "@/components/ui/button";
import { MAX_HINTS_PER_GAME } from "@/lib/constants";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/difficulty";
import { buildPublicMetadata } from "@/lib/seo";
import { cn } from "@/lib/ui";

export const metadata: Metadata = buildPublicMetadata({
  title: "Play Chess Against AI — 5 Stockfish Opponents with Commentary",
  description:
    "Challenge five Stockfish-backed chess AI opponents from 800 Beginner to 2300 Grandmaster on Abay Chess. Get move commentary, hints, post-game engine analysis, and PGN export.",
  path: "/ai-chess",
  keywords: [
    "play chess against ai",
    "chess ai opponent",
    "free chess vs computer",
    "stockfish chess online",
    "chess ai commentary",
  ],
});

export default function AiChessPage() {
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={[
          buildWebApplicationSchema(),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Play Chess Against AI", path: "/ai-chess" },
          ]),
        ]}
      />

      <Section width="app" padding="md" className="flex-1 pt-8 sm:pt-12 pb-14">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Play Chess Against AI" },
          ]}
        />

        <header className="space-y-5 pb-10 border-b border-border/70 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Stockfish Engine + Persona Commentary
          </p>
          <Display level={1} className="text-[2.25rem] leading-[1.05] sm:text-[3.25rem]">
            Play chess against <em>AI</em> that tells you what it thinks.
          </Display>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Most chess bots play silently and crush openings without context. Abay Chess pairs an
            in-browser Stockfish WebAssembly engine with five distinct personalities — from
            encouraging newcomer Pip (800 Elo) to uncompromising Grandmaster Kasparova (2300 Elo) —
            so every game teaches real ideas as you play.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/sign-up"
              prefetch={false}
              className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
            >
              Start free AI game
            </Link>
            <Link
              href="/play?mode=ai"
              prefetch={false}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
            >
              Open AI Seat in Lobby
            </Link>
          </div>
        </header>

        {/* Five AI Personas */}
        <section aria-labelledby="ai-roster-heading" className="py-10 space-y-6">
          <div>
            <h2 id="ai-roster-heading" className="font-display text-2xl sm:text-3xl text-foreground">
              Meet all five AI chess opponents
            </h2>
            <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
              Choose White, Black, or Random color. Beginner and Casual tiers include{" "}
              {MAX_HINTS_PER_GAME} hints per game.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {DIFFICULTY_ORDER.map((id) => {
              const cfg = DIFFICULTIES[id];
              return (
                <article
                  key={id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        <Bot className="size-3.5" aria-hidden />
                        {cfg.label}
                      </span>
                      <span className="font-mono text-sm font-bold text-foreground">
                        {cfg.aiRating} Elo
                      </span>
                    </div>
                    <h3 className="font-display text-2xl text-foreground">{cfg.persona.name}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {cfg.description}
                    </p>
                    <blockquote className="rounded-xl border border-border/70 bg-background/60 p-3 text-xs italic text-muted-foreground">
                      &ldquo;{SAMPLE_LINE[id]}&rdquo;
                    </blockquote>
                  </div>

                  <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{cfg.hintsAllowed ? `${MAX_HINTS_PER_GAME} hints available` : "No hints"}</span>
                    <span>Take-backs allowed</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* How the Engine & Review Tools Work */}
        <section aria-labelledby="ai-features-heading" className="py-10 border-t border-border/70 space-y-6">
          <h2 id="ai-features-heading" className="font-display text-2xl sm:text-3xl text-foreground">
            Engine architecture &amp; post-game learning tools
          </h2>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
              <Cpu className="size-5 text-primary" aria-hidden />
              <h3 className="text-sm font-bold text-foreground">Stockfish 18 + SF11 Fallback</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Runs Stockfish 18 WASM in modern browsers and automatically falls back to Stockfish
                11 on devices without WASM SIMD so AI play stays reliable everywhere.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
              <Lightbulb className="size-5 text-primary" aria-hidden />
              <h3 className="text-sm font-bold text-foreground">Up to {MAX_HINTS_PER_GAME} Hints</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                At Beginner (Pip) and Casual (Marco) difficulties, request a hint when stuck to see
                a strong candidate move idea without spoiling the entire game.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
              <RotateCcw className="size-5 text-primary" aria-hidden />
              <h3 className="text-sm font-bold text-foreground">Honest AI Ratings &amp; Undo</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Your vs-AI Elo tracks separately from your vs-Humans Elo. Using a take-back turns the
                session unrated automatically so leaderboard standings stay accurate.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
              <FileSpreadsheet className="size-5 text-primary" aria-hidden />
              <h3 className="text-sm font-bold text-foreground">Game Review &amp; PGN Export</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Inspect completed matches move by move in Match History with Stockfish evaluation or
                copy/download standard `.pgn` files anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Related Links */}
        <section className="rounded-2xl border border-border bg-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              Want a structured plan for practicing against chess AI?
            </h2>
            <p className="text-xs text-muted-foreground">
              Read our step-by-step AI training guide or switch to live human matchmaking.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/guides/how-to-play-against-chess-ai"
              className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
            >
              <span>Read AI Training Guide</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/online-chess"
              className={cn(buttonVariants({ variant: "ghost" }), "gap-1.5")}
            >
              <span>Explore Online Multiplayer</span>
            </Link>
          </div>
        </section>
      </Section>

      <LandingFooter />
    </div>
  );
}
