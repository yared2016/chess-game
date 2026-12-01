"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isFeatureEnabled, type FeatureFlagKey } from "@/lib/feature-flags";
import { cn, focusRing } from "@/lib/ui";

export interface NavLink {
  href: string;
  label: string;
  className?: string;
  featureFlag?: FeatureFlagKey;
}

const ALL_NAV_LINKS: NavLink[] = [
  { href: "/play", label: "Play" },
  { href: "/players", label: "Players" },
  { href: "/puzzles", label: "Puzzles", featureFlag: "puzzles" },
  { href: "/tournaments", label: "Tournaments", featureFlag: "tournaments" },
  { href: "/leaderboard", label: "Leaderboard" },
];

/** Shown once the player is signed in, omitting temporarily disabled features. */
export const NAV_LINKS: NavLink[] = ALL_NAV_LINKS.filter(
  (link) => !link.featureFlag || isFeatureEnabled(link.featureFlag),
);

/** Shown to guests — public, crawlable discovery routes plus Leaderboard. */
export const PUBLIC_NAV_LINKS: NavLink[] = [
  { href: "/online-chess", label: "Multiplayer" },
  { href: "/ai-chess", label: "AI Chess" },
  { href: "/ethiopia", label: "Ethiopia" },
  { href: "/guides", label: "Guides", className: "hidden sm:inline-flex" },
  { href: "/leaderboard", label: "Leaderboard" },
];

function isActive(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Active-route aware links. A horizontally scrollable row on mobile (NFR-6) so
 * the header never wraps to two lines at 360 px.
 */
export function NavLinks({ links, className }: { links: NavLink[]; className?: string }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className={cn("flex min-w-0 items-center gap-0.5 overflow-x-auto no-scrollbar", className)}
    >
      {links.map((link) => {
        const active = isActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors",
              // The 36px touch floor the shared Button already carries; these
              // are plain links, so they ask for it themselves.
              "pointer-coarse:min-h-9",
              focusRing,
              active
                ? "bg-primary/12 text-primary"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              link.className,
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
