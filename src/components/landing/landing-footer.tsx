"use client";

// src/components/landing/landing-footer.tsx [U1]
// Clean, semantic footer with platform brand, categorized internal links,
// legal links, and open-source/CC-BY-3.0 attributions.
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { BrandLogo } from "@/components/ui/brand-logo";
import { PIECE_MODEL_CREDIT } from "@/lib/constants";
import { cn, focusRing } from "@/lib/ui";

const FOOTER_COLUMNS = [
  {
    heading: "Play & Compete",
    links: [
      { href: "/online-chess", label: "Online Multiplayer" },
      { href: "/ai-chess", label: "Play Against AI" },
      { href: "/ethiopia", label: "Chess in Ethiopia" },
      { href: "/leaderboard", label: "Leaderboard" },
      { href: "/play", label: "Play Lobby" },
    ],
  },
  {
    heading: "Learn Chess",
    links: [
      { href: "/guides", label: "All Chess Guides" },
      { href: "/guides/how-to-play-chess-online", label: "How to Play Online" },
      { href: "/guides/how-to-play-against-chess-ai", label: "Chess AI Training" },
      { href: "/guides/chess-rules-for-beginners", label: "Chess Rules" },
      { href: "/guides/chess-in-ethiopia", label: "Ethiopian Community" },
    ],
  },
  {
    heading: "Legal & Trust",
    links: [
      { href: "/legal", label: "Legal Center" },
      { href: "/legal/terms", label: "Terms of Service" },
      { href: "/legal/privacy", label: "Privacy Policy" },
      { href: "/legal/payments", label: "ETB Payments & Tariffs" },
    ],
  },
];

export function LandingFooter() {
  const { isLoaded, isSignedIn } = useAuth();

  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto w-full max-w-[80rem] px-4 py-10 sm:px-6 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-4 space-y-4">
            <BrandLogo variant="footer" href="/" priority={false} />
            <p className="max-w-[38ch] text-[13px] leading-relaxed text-muted-foreground">
              An online 3D and 2D chess platform with physically lit rooms, five Stockfish-backed
              AI opponents, rated matchmaking, and optional ETB settlements via Telebirr and CBE.
            </p>
            {isLoaded && !isSignedIn && (
              <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                <Link
                  href="/sign-up"
                  prefetch={false}
                  className={cn("text-primary hover:underline underline-offset-4", focusRing)}
                >
                  Create free account
                </Link>
                <span aria-hidden className="text-muted-foreground/50">·</span>
                <Link
                  href="/sign-in"
                  prefetch={false}
                  className={cn("text-muted-foreground hover:text-foreground", focusRing)}
                >
                  Sign in
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 grid grid-cols-2 gap-8 sm:grid-cols-3">
            {FOOTER_COLUMNS.map((col) => (
              <nav key={col.heading} aria-label={col.heading} className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {col.heading}
                </h3>
                <ul className="space-y-2">
                  {col.links.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "inline-flex min-h-7 items-center rounded-sm text-[13px]",
                          "text-muted-foreground transition-colors duration-(--dur-micro) hover:text-foreground",
                          focusRing,
                        )}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-10 border-t border-border/60 pt-5 flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} Abay Chess. All rights reserved.</p>
          <p className="text-[11px] leading-relaxed">
            {PIECE_MODEL_CREDIT.text} · Room HDRIs via Poly Haven (CC0) · Engine powered by Stockfish (GPL v3).
          </p>
        </div>
      </div>
    </footer>
  );
}
