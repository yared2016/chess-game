"use client";

import { createContext, useContext, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { UserButton, useAuth } from "@clerk/nextjs";
import { NavLinks, NAV_LINKS, PUBLIC_NAV_LINKS } from "@/components/nav/nav-links";
import { buttonVariants } from "@/components/ui/button";
import { useConvexAuth, useQuery } from "convex/react";
import {
  History,
  Settings,
  MessageSquarePlus,
  Bell,
  Users,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { cn } from "@/lib/ui";

const SignedInLeftMenus = dynamic(
  () => import("./signed-in-menus").then((mod) => mod.SignedInLeftMenus),
  { ssr: false },
);

const SignedInMobileMenu = dynamic(
  () => import("./signed-in-menus").then((mod) => mod.SignedInMobileMenu),
  { ssr: false },
);

interface HeaderAuthContextValue {
  profileHref: string | null;
  portalSession: ReturnType<typeof useQuery<typeof api.staff.getPortalSession>>;
}

const HeaderAuthContext = createContext<HeaderAuthContextValue | null>(null);

/** Shares `players.me` and `staff.getPortalSession` once across SiteHeader slots. */
export function HeaderAuthProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.players.me, isAuthenticated ? {} : "skip");
  const portalSession = useQuery(api.staff.getPortalSession, isAuthenticated ? {} : "skip");
  const profileHref = isAuthenticated && me ? `/profile/${encodeURIComponent(me.username)}` : null;

  return (
    <HeaderAuthContext.Provider value={{ profileHref, portalSession }}>
      {children}
    </HeaderAuthContext.Provider>
  );
}

function useHeaderAuthState() {
  const shared = useContext(HeaderAuthContext);
  const { isAuthenticated } = useConvexAuth();
  const shouldQuery = shared === null && isAuthenticated;
  const me = useQuery(api.players.me, shouldQuery ? {} : "skip");
  const portalSession = useQuery(api.staff.getPortalSession, shouldQuery ? {} : "skip");

  if (shared !== null) {
    return shared;
  }
  return {
    profileHref: isAuthenticated && me ? `/profile/${encodeURIComponent(me.username)}` : null,
    portalSession,
  };
}

export function AuthNavLinks() {
  const { isLoaded, isSignedIn } = useAuth();
  const { profileHref, portalSession } = useHeaderAuthState();
  const isStaffSession =
    portalSession?.role === "owner" || portalSession?.role === "staff_admin";

  const links = isLoaded && isSignedIn
    ? isStaffSession
      ? [
          {
            href: portalSession?.role === "owner" ? "/owner" : "/admin",
            label: portalSession?.role === "owner" ? "Owner Portal" : "Admin Console",
            className:
              portalSession?.role === "owner"
                ? "inline-flex font-semibold text-amber-500 border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 rounded-lg hover:bg-amber-500/20"
                : "inline-flex font-semibold text-emerald-500 border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 rounded-lg hover:bg-emerald-500/20",
          },
        ]
      : [
          ...NAV_LINKS.map((link) => ({
            ...link,
            className: cn("hidden md:inline-flex", link.className),
          })),
          ...(profileHref ? [{ href: profileHref, label: "Profile", className: "hidden md:inline-flex" }] : []),
          { href: "/wallet", label: "Wallet", className: "hidden md:inline-flex" },
        ]
    : PUBLIC_NAV_LINKS;
  return <NavLinks links={links} />;
}

export function AuthActions() {
  const { isLoaded, isSignedIn } = useAuth();
  const { profileHref, portalSession } = useHeaderAuthState();
  const isStaffSession =
    portalSession?.role === "owner" || portalSession?.role === "staff_admin";

  if (!isLoaded) {
    // Preserve layout space with placeholder while loading so logged-in users never
    // experience a flash of "Sign in" / "Sign up" on page refresh.
    return <div aria-hidden className="h-8 w-[8.25rem]" />;
  }

  if (isSignedIn) {
    if (isStaffSession) {
      return (
        <div className="flex items-center gap-2">
          <UserButton />
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2">
        <SignedInLeftMenus />

        {/* Desktop UserButton */}
        <div className="hidden sm:block">
          <UserButton>
            <UserButton.MenuItems>
              <UserButton.Link label="Friends & Social" labelIcon={<Users size={16} />} href="/friends" />
              <UserButton.Link label="Notifications" labelIcon={<Bell size={16} />} href="/notifications" />
              <UserButton.Link label="Match History" labelIcon={<History size={16} />} href="/history" />
              <UserButton.Link label="Settings" labelIcon={<Settings size={16} />} href="/settings" />
              <UserButton.Link label="Feedback & Support" labelIcon={<MessageSquarePlus size={16} />} href="/feedback" />
            </UserButton.MenuItems>
          </UserButton>
        </div>

        {/* Mobile Full Feature Menu */}
        <SignedInMobileMenu profileHref={profileHref} />
      </div>
    );
  }

  return (
    <>
      <Link
        prefetch={false}
        href="/sign-in"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        Sign in
      </Link>
      <Link prefetch={false} href="/sign-up" className={buttonVariants({ size: "sm" })}>
        Sign up
      </Link>
    </>
  );
}

/** Landing-page call to action; same reasoning as `AuthActions`. */
export function HeroActions() {
  const { isLoaded, isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const portalSession = useQuery(api.staff.getPortalSession, isAuthenticated ? {} : "skip");

  if (!isLoaded) {
    return <div aria-hidden className="h-11 w-48" />;
  }

  if (isSignedIn) {
    if (portalSession?.role === "owner") {
      return (
        <Link prefetch={false} href="/owner" className={buttonVariants({ size: "lg" })}>
          Open Owner Portal
        </Link>
      );
    }
    if (portalSession?.role === "staff_admin") {
      return (
        <Link prefetch={false} href="/admin" className={buttonVariants({ size: "lg" })}>
          Open Admin Console
        </Link>
      );
    }
    return (
      <>
        <Link prefetch={false} href="/play" className={buttonVariants({ size: "lg" })}>
          Play now
        </Link>
        <Link prefetch={false} href="/leaderboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Leaderboard
        </Link>
      </>
    );
  }

  return (
    <>
      <Link prefetch={false} href="/sign-up" className={buttonVariants({ size: "lg" })}>
        Create an account
      </Link>
      <Link
        prefetch={false}
        href="/sign-in"
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        Sign in
      </Link>
    </>
  );
}
