"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

/**
 * Enforces:
 * 1. Dedicated Admin/Owner accounts never use Player routes (redirects them to /admin or /owner).
 * 2. Player accounts must complete onboarding before accessing player routes.
 */
export function ProfileCompletionGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();

  const session = useQuery(
    api.staff.getPortalSession,
    isAuthenticated ? {} : "skip",
  );
  // Subscribe in parallel so Convex deduplicates against SiteHeader's `players.me`
  // query instead of waiting sequentially for `getPortalSession` to land first.
  const me = useQuery(
    api.players.me,
    isAuthenticated ? {} : "skip",
  );

  const isStaffSession = session?.role === "owner" || session?.role === "staff_admin";
  const staffRedirect = session?.role === "owner" ? "/owner" : "/admin";

  useEffect(() => {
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
  }, [authLoading, isAuthenticated, session, isStaffSession, staffRedirect, me, pathname, router]);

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

  // Wait for auth + session + player check BEFORE mounting protected children once
  // (avoids mount -> unmount -> remount flicker on cold load when isAuthenticated
  // transitions false -> true while Convex mints the Clerk JWT).
  if ((authLoading || isAuthenticated) && pathname !== "/complete-profile") {
    if (authLoading || !isAuthenticated || session === undefined || me === undefined) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <div className="size-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Checking player credentials...</p>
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
