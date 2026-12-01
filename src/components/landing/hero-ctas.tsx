"use client";
// src/components/landing/hero-ctas.tsx  [U1]
// §3: "▐ Play now ▌ Watch live games". Two buttons, always the same two labels and
// the same footprint — only the destination of the first one depends on Clerk, so
// nothing moves when `useAuth()` resolves.
//
// Semantics are the ones `HeroActions` (nav/auth-nav.tsx) has today: a signed-in
// visitor goes straight to the lobby, a guest goes to sign-up. Why client-side and
// not `auth()`: see the note at the top of auth-nav.tsx.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/ui";

/** Both hero buttons are taller than the app's default 36px control. */
/* `transition-colors` replaces buttonVariants' `transition-all`, which would
   otherwise animate height and width too. */
const HERO_BUTTON = "h-11 cursor-pointer px-5 text-[15px] transition-colors duration-(--dur-micro)";

export function HeroCtas({ className }: { className?: string }) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  // While Clerk loads, point at /play: the proxy sends a guest to /sign-in with the
  // destination attached, which is the same place the sign-up link lands them.
  const playHref = isLoaded && !isSignedIn ? "/sign-up" : "/play";

  const handleWatchLive = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const section = document.getElementById("live-now");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        window.history.pushState(null, "", "#live-now");
      } catch {}
    } else {
      router.push("/play#at-the-boards");
    }
  };

  if (!isLoaded) {
    return (
      <div className={cn("grid gap-3", className)}>
        <div className="flex flex-wrap items-center gap-3 min-h-11">
          <Link
            prefetch={false}
            href="/sign-up"
            className={cn(buttonVariants({ size: "lg" }), HERO_BUTTON)}
          >
            Play now
          </Link>
          <Link
            href="/online-chess"
            prefetch={false}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), HERO_BUTTON)}
          >
            Explore modes
          </Link>
          <a
            href="#live-now"
            onClick={handleWatchLive}
            className={cn(
              buttonVariants({ variant: "ghost", size: "lg" }),
              HERO_BUTTON,
              "text-muted-foreground hover:text-foreground",
            )}
          >
            Watch live
          </a>
        </div>
      </div>
    );
  }

  if (isSignedIn) {
    return (
      <div className={cn("grid gap-3", className)}>
        <div className="flex flex-wrap items-center gap-3 min-h-11">
          <Link
            href="/play"
            prefetch={false}
            className={cn(buttonVariants({ size: "lg" }), HERO_BUTTON)}
          >
            Play now
          </Link>
          <a
            href="#live-now"
            onClick={handleWatchLive}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), HERO_BUTTON)}
          >
            Watch live games
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("grid gap-3", className)}>
      <div className="flex flex-wrap items-center gap-3 min-h-11">
        <Link
          prefetch={false}
          href="/sign-up"
          className={cn(buttonVariants({ size: "lg" }), HERO_BUTTON)}
        >
          Play now
        </Link>
        <Link
          href="/online-chess"
          prefetch={false}
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), HERO_BUTTON)}
        >
          Explore modes
        </Link>
        <Link
          prefetch={false}
          href="/sign-in"
          className={cn(
            buttonVariants({ variant: "ghost", size: "lg" }),
            HERO_BUTTON,
            "text-muted-foreground hover:text-foreground",
          )}
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
