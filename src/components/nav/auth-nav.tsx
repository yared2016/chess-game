"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { UserButton, useAuth, useClerk, useUser } from "@clerk/nextjs";
import { NavLinks, NAV_LINKS, PUBLIC_NAV_LINKS } from "@/components/nav/nav-links";
import { buttonVariants } from "@/components/ui/button";
import { useConvexAuth, useQuery } from "convex/react";
import {
  User,
  Wallet,
  Settings,
  History,
  Sun,
  Moon,
  LogOut,
  UserCog,
  ChevronRight,
  Target,
  Trophy,
  MessageSquarePlus,
  Swords,
  Bell,
  Users,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { cn, initials, useIsMounted } from "@/lib/ui";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { BalancePill } from "@/components/wallet/balance-pill";
import { NotificationsMenu } from "@/components/nav/notifications-menu";
import { FriendsMenu } from "@/components/nav/friends-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTheme } from "next-themes";
import { formatRating } from "@/lib/format";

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

/** Mobile-exclusive profile and navigation dropdown menu */
function MobileAccountMenu({
  profileHref,
}: {
  profileHref: string | null;
}) {
  const { user } = useUser();
  const { openUserProfile, signOut } = useClerk();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const mounted = useIsMounted();
  const menuRef = useRef<HTMLDivElement>(null);

  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.players.me, isAuthenticated ? {} : "skip");
  const incomingRequests = useQuery(
    api.friends.myIncomingRequests,
    isAuthenticated && open ? {} : "skip",
  );
  const unreadCount =
    useQuery(
      api.notifications.getUnreadCount,
      isAuthenticated && open ? {} : "skip",
    ) ?? 0;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const username = me?.username ?? user?.username ?? user?.firstName ?? "Player";
  const avatarUrl = me?.avatarUrl ?? user?.imageUrl;
  const isDark = mounted ? resolvedTheme === "dark" : true;
  const pendingFriendsCount = incomingRequests?.length ?? 0;

  const toggleTheme = () => {
    setTheme(isDark ? "light" : "dark");
  };

  const handleNavClick = () => {
    // Delay unmounting menu briefly so Next.js processes navigation without event abortion
    setTimeout(() => {
      setOpen(false);
    }, 120);
  };

  return (
    <div className="relative sm:hidden" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 rounded-full p-0.5 focus:outline-none focus:ring-2 focus:ring-primary"
        aria-label="Open player menu"
      >
        <Avatar className="size-8 ring-1 ring-border">
          <AvatarImage src={avatarUrl} alt={username} />
          <AvatarFallback className="text-xs font-bold">{initials(username)}</AvatarFallback>
        </Avatar>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 z-50 w-72 rounded-2xl border border-border bg-card p-3 shadow-2xl animate-in fade-in zoom-in-95 duration-150 space-y-3">
          {/* User Header */}
          <div className="flex items-center gap-3 border-b border-border/70 pb-3 px-1">
            <Avatar className="size-10 ring-2 ring-primary/30">
              <AvatarImage src={avatarUrl} alt={username} />
              <AvatarFallback className="text-sm font-bold">{initials(username)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-foreground truncate">{username}</p>
              <p className="text-[11px] font-mono text-muted-foreground">
                Rating: {me?.rating ? formatRating(me.rating) : "Unrated"}
              </p>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-1 [&_svg]:pointer-events-none">
            <Link
              href="/play"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-primary bg-primary/10 hover:bg-primary/15 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Swords className="size-4 text-primary" />
                <span>Play Chess</span>
              </div>
              <ChevronRight className="size-3.5 text-primary" />
            </Link>

            {profileHref && (
              <Link
                href={profileHref}
                onClick={handleNavClick}
                className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <User className="size-4 text-primary" />
                  <span>My Profile</span>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </Link>
            )}

            <Link
              href="/friends"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Users className="size-4 text-emerald-500" />
                <span>Friends & Social</span>
              </div>
              <div className="flex items-center gap-1.5">
                {pendingFriendsCount > 0 && (
                  <span className="rounded-full bg-emerald-500 px-1.5 py-0.2 text-[10px] font-black text-white">
                    {pendingFriendsCount}
                  </span>
                )}
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </div>
            </Link>

            <Link
              href="/notifications"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Bell className="size-4 text-primary" />
                <span>Notifications</span>
              </div>
              <div className="flex items-center gap-1.5">
                {unreadCount > 0 && (
                  <span className="rounded-full bg-primary/20 px-1.5 py-0.2 text-[10px] font-black text-primary">
                    {unreadCount}
                  </span>
                )}
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </div>
            </Link>

            {isFeatureEnabled("puzzles") && (
              <Link
                href="/puzzles"
                onClick={handleNavClick}
                className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Target className="size-4 text-amber-500" />
                  <span>Tactical Puzzles</span>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </Link>
            )}

            {isFeatureEnabled("tournaments") && (
              <Link
                href="/tournaments"
                onClick={handleNavClick}
                className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Trophy className="size-4 text-indigo-500" />
                  <span>Tournaments & Arenas</span>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </Link>
            )}

            <Link
              href="/leaderboard"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Trophy className="size-4 text-amber-500" />
                <span>Leaderboard</span>
              </div>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/history"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <History className="size-4 text-primary" />
                <span>Match History</span>
              </div>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/wallet"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Wallet className="size-4 text-emerald-500" />
                <span>ETB Wallet</span>
              </div>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/settings"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Settings className="size-4 text-muted-foreground" />
                <span>Settings</span>
              </div>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </Link>

            <Link
              href="/feedback"
              onClick={handleNavClick}
              className="flex items-center justify-between p-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <MessageSquarePlus className="size-4 text-emerald-500" />
                <span>Feedback & Support</span>
              </div>
              <ChevronRight className="size-3.5 text-muted-foreground" />
            </Link>
          </div>

          {/* Theme Toggle Switch */}
          <div className="border-t border-border/70 pt-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-between w-full p-2.5 rounded-xl bg-muted/50 hover:bg-muted transition-colors text-left"
              aria-label="Toggle theme"
            >
              <div className="flex items-center gap-2.5 text-xs font-bold text-foreground">
                {isDark ? <Moon className="size-4 text-amber-400" /> : <Sun className="size-4 text-amber-500" />}
                <span>{isDark ? "Dark Theme" : "Light Theme"}</span>
              </div>
              <div
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out",
                  isDark ? "bg-primary" : "bg-muted-foreground/30"
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out",
                    isDark ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </div>
            </button>
          </div>

          {/* Account Actions */}
          <div className="border-t border-border/70 pt-2 space-y-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openUserProfile();
              }}
              className="flex items-center gap-2.5 w-full p-2 rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <UserCog className="size-4" />
              <span>Manage Account</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                signOut();
              }}
              className="flex items-center gap-2.5 w-full p-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors"
            >
              <LogOut className="size-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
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
        <FriendsMenu />
        <NotificationsMenu />
        <BalancePill />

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
        <MobileAccountMenu profileHref={profileHref} />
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
        <Link href="/owner" className={buttonVariants({ size: "lg" })}>
          Open Owner Portal
        </Link>
      );
    }
    if (portalSession?.role === "staff_admin") {
      return (
        <Link href="/admin" className={buttonVariants({ size: "lg" })}>
          Open Admin Console
        </Link>
      );
    }
    return (
      <>
        <Link href="/play" className={buttonVariants({ size: "lg" })}>
          Play now
        </Link>
        <Link href="/leaderboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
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
