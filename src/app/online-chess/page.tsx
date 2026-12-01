import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Eye,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildWebApplicationSchema,
} from "@/components/seo/json-ld";
import { Display } from "@/components/ui-kit/display";
import { MiniBoard } from "@/components/ui-kit/mini-board";
import { Section } from "@/components/ui-kit/section";
import { buttonVariants } from "@/components/ui/button";
import { QUEUE_BASE_RANGE, QUEUE_WIDEN_INTERVAL_MS, QUEUE_WIDEN_STEP } from "@/lib/constants";
import { ROOMS, ROOM_ORDER } from "@/lib/rooms";
import { buildPublicMetadata } from "@/lib/seo";
import { cn } from "@/lib/ui";

export const metadata: Metadata = buildPublicMetadata({
  title: "Online Multiplayer Chess — Free & ETB Matches in 3D",
  description:
    "Play online multiplayer chess in your browser on Abay Chess. Join rated matchmaking, challenge friends across Bullet, Blitz, and Rapid clocks, or sit in five 3D rooms with 2D fallback.",
  path: "/online-chess",
  keywords: [
    "online multiplayer chess",
    "free chess online",
    "real-time chess online",
    "online chess with friends",
    "3d chess online",
  ],
});

const TIME_CONTROLS = [
  { group: "Bullet", formats: "1+0 · 2+1", detail: "Fast tactical reflexes and quick rematches." },
  { group: "Blitz", formats: "3+0 · 3+2 · 5+0 · 5+3", detail: "Classic online pace with optional increment." },
  { group: "Rapid", formats: "10+0 · 15+10", detail: "Time to calculate variations and avoid blunders." },
  { group: "Unlimited", formats: "Casual", detail: "No countdown pressure for friends and study games." },
];

export default function OnlineChessPage() {
  const widenSeconds = Math.round(QUEUE_WIDEN_INTERVAL_MS / 1000);

  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      <JsonLd
        data={[
          buildWebApplicationSchema(),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Online Multiplayer Chess", path: "/online-chess" },
          ]),
        ]}
      />

      <Section width="app" padding="md" className="flex-1 pt-8 sm:pt-12 pb-14">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Online Multiplayer Chess" },
          ]}
        />

        <header className="grid gap-8 lg:grid-cols-12 lg:items-center pb-10 border-b border-border/70">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Real-Time Browser Multiplayer
            </p>
            <Display level={1} className="text-[2.25rem] leading-[1.05] sm:text-[3.25rem]">
              Online multiplayer chess in <em>3D</em> and 2D.
            </Display>
            <p className="max-w-[58ch] text-[15px] leading-relaxed text-muted-foreground">
              Take a seat across from real players in physically lit 3D rooms or switch cleanly to
              2D anytime. Abay Chess pairs server-validated chess rules and Fischer clocks with both
              free matchmaking and optional Ethiopian Birr (ETB) matches.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/sign-up"
                prefetch={false}
                className={cn(buttonVariants({ size: "lg" }), "h-11 px-5")}
              >
                Create free account
              </Link>
              <Link
                href="/play?mode=online"
                prefetch={false}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 px-5")}
              >
                Open Play Lobby
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm max-w-[300px] w-full space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">2D &amp; 3D Synchronized</span>
                <span className="font-mono">5+3 Blitz</span>
              </div>
              <MiniBoard
                fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5"
                size={240}
                lastMove={{ from: "b1", to: "c3" }}
                label="Italian Game multiplayer chess position"
                className="w-full h-auto rounded-lg"
              />
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Every move is validated server-side with full castling, en passant, promotion, and
                draw-claim support.
              </p>
            </div>
          </div>
        </header>

        {/* Core Multiplayer Modes */}
        <section aria-labelledby="multiplayer-modes-heading" className="py-10 space-y-6">
          <h2 id="multiplayer-modes-heading" className="font-display text-2xl sm:text-3xl text-foreground">
            Three ways to play against real opponents
          </h2>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Swords className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-bold text-foreground">Rated Quick Matchmaking</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Queue against active players near your Elo rating. Matching opens within ±
                {QUEUE_BASE_RANGE} rating points and widens by ±{QUEUE_WIDEN_STEP} every{" "}
                {widenSeconds} seconds until a seat fills.
              </p>
            </article>

            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Users className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-bold text-foreground">Direct Friend Challenges</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Search any registered player by username or email, choose your preferred time
                control, and send a free or optionally ETB-staked direct match challenge with an
                automatic 10-minute acceptance window.
              </p>
            </article>

            <article className="rounded-2xl border border-border bg-card p-6 space-y-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Eye className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-bold text-foreground">Pass-and-Play &amp; Spectating</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Share one screen for unrated local two-player chess with automatic seat-flipping, or
                watch active online matches live in read-only spectator mode once signed in.
              </p>
            </article>
          </div>
        </section>

        {/* Time Controls */}
        <section aria-labelledby="time-controls-heading" className="py-10 border-t border-border/70 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="time-controls-heading" className="font-display text-2xl sm:text-3xl text-foreground">
                Time controls built for every pace
              </h2>
              <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
                Server-authoritative Fischer clocks track base minutes and per-move increments across
                every live online game.
              </p>
            </div>
            <Clock className="size-6 text-primary hidden sm:block" aria-hidden />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TIME_CONTROLS.map((tc) => (
              <div key={tc.group} className="rounded-2xl border border-border bg-card/70 p-5 space-y-2">
                <h3 className="text-base font-bold text-foreground">{tc.group}</h3>
                <p className="font-mono text-xs font-semibold text-primary">{tc.formats}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{tc.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Five 3D Rooms */}
        <section aria-labelledby="rooms-heading" className="py-10 border-t border-border/70 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="rooms-heading" className="font-display text-2xl sm:text-3xl text-foreground">
                Five 3D rooms plus custom table colors
              </h2>
              <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
                Each player sees the game inside their chosen environment, with instant 2D fallback
                if a browser does not support WebGL2.
              </p>
            </div>
            <Sparkles className="size-6 text-primary hidden sm:block" aria-hidden />
          </div>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {ROOM_ORDER.map((id) => {
              const room = ROOMS[id];
              return (
                <li key={id} className="rounded-2xl border border-border bg-card p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="size-4 rounded-full border border-border"
                      style={{ backgroundColor: room.lights.key.color }}
                    />
                    <h3 className="text-sm font-bold text-foreground">{room.label}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{room.description}</p>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Fair Play & Next Steps */}
        <section className="mt-4 rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
              <ShieldCheck className="size-4" aria-hidden />
              <span>Fair Play &amp; Rating Integrity</span>
            </div>
            <h2 className="text-xl font-bold text-foreground">
              Explore AI training, Ethiopian ETB rules, and guides
            </h2>
            <p className="text-sm text-muted-foreground">
              Want to warm up before queuing? Practice against our five Stockfish AI opponents or
              read our online chess guide.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/ai-chess"
              className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
            >
              <span>Play vs Chess AI</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/guides/how-to-play-chess-online"
              className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
            >
              <span>Read Online Guide</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
            <Link
              href="/leaderboard"
              className={cn(buttonVariants({ variant: "ghost" }), "gap-1.5")}
            >
              <span>View Leaderboard</span>
            </Link>
          </div>
        </section>
      </Section>

      <LandingFooter />
    </div>
  );
}
