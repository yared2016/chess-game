"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { buttonVariants } from "@/components/ui/button";
import { isFeatureEnabled } from "@/lib/feature-flags";

/**
 * Enforces:
 * 1. Dedicated Admin/Owner accounts never use Player routes (redirects them to /admin or /owner).
 * 2. Player accounts must complete onboarding before accessing player routes.
 */
export function ProfileCompletionGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const [authStalled, setAuthStalled] = useState(false);

  const isDisabledFeatureRoute =
    (!isFeatureEnabled("puzzles") && (pathname === "/puzzles" || pathname.startsWith("/puzzles/"))) ||
    (!isFeatureEnabled("tournaments") && (pathname === "/tournaments" || pathname.startsWith("/tournaments/")));

  const isWaitingForGate =
    !isDisabledFeatureRoute &&
    pathname !== "/complete-profile" &&
    (authLoading || isAuthenticated);

  const session = useQuery(
    api.staff.getPortalSession,
    isAuthenticated && !isDisabledFeatureRoute ? {} : "skip",
  );
  // Subscribe in parallel so Convex deduplicates against SiteHeader's `players.me`
  // query instead of waiting sequentially for `getPortalSession` to land first.
  const me = useQuery(
    api.players.me,
    isAuthenticated && !isDisabledFeatureRoute ? {} : "skip",
  );

  const gatePending =
    isWaitingForGate &&
    (authLoading || !isAuthenticated || session === undefined || me === undefined);

  useEffect(() => {
    if (!gatePending) return;
    const timer = window.setTimeout(() => setAuthStalled(true), 6000);
    return () => window.clearTimeout(timer);
  }, [gatePending]);

  const isStaffSession = session?.role === "owner" || session?.role === "staff_admin";
  const staffRedirect = session?.role === "owner" ? "/owner" : "/admin";

  useEffect(() => {
    if (isDisabledFeatureRoute) return;
    if (authLoading || !isAuthenticated || session === undefined) return;
    if (isStaffSession) {
      if (!pathname.startsWith(staffRedirect)) {
        router.replace(staffRedirect);
      }
      return;
    }
    if (me && me.profileCompleted !== true && pathname !== "/complete-profile") {
      router.replace("/complete-profile");
    }
  }, [isDisabledFeatureRoute, authLoading, isAuthenticated, session, isStaffSession, staffRedirect, me, pathname, router]);

  if (isDisabledFeatureRoute) {
    return <>{children}</>;
  }

  if ((authLoading || isAuthenticated) && isStaffSession) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <p className="text-sm text-muted-foreground">
          Redirecting to {session?.role === "owner" ? "Owner Executive Dashboard" : "Admin Operations Console"}…
        </p>
      </div>
    );
  }

  if ((authLoading || isAuthenticated) && pathname !== "/complete-profile") {
    if (gatePending) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 px-4 text-center">
          <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">
            {authStalled
              ? "Session verification is taking longer than expected."
              : "Checking player credentials..."}
          </p>
          {authStalled && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={buttonVariants({ size: "sm" })}
              >
                Reload page
              </button>
              <Link href="/sign-in" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Sign in again
              </Link>
              <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Return Home
              </Link>
            </div>
          )}
        </div>
      );
    }
    if (me && me.profileCompleted !== true) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Redirecting to profile setup...</p>
        </div>
      );
    }
  }

  return <>{children}</>;
}
