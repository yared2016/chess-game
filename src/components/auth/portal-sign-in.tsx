"use client";

import { Component, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignIn, useAuth, useClerk } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { Crown, ShieldCheck, LogOut, ArrowRight, Loader2, Lock, RefreshCw } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

class PortalSessionBoundary extends Component<
  { children: ReactNode; onRetry: () => void; onSignOut: () => void; portalLabel: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Could not verify {this.props.portalLabel} session
            </h2>
            <p className="text-xs text-muted-foreground font-mono break-all">
              {this.state.error.message}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={this.props.onRetry} className="w-full gap-2">
              <RefreshCw className="size-4" /> Reload page
            </Button>
            <Button type="button" variant="outline" onClick={this.props.onSignOut} className="w-full gap-2">
              <LogOut className="size-4" /> Sign out &amp; switch account
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface PortalSignInProps {
  portal: "admin" | "owner";
}

function PortalSignedInStatus({
  portal,
  signingOut,
  onSwitchAccount,
}: {
  portal: "admin" | "owner";
  signingOut: boolean;
  onSwitchAccount: () => void;
}) {
  const router = useRouter();
  const { isConvexAuth, session } = usePortalSessionQuery();
  const [stalled, setStalled] = useState(false);
  const isOwnerPortal = portal === "owner";
  const targetRoute = isOwnerPortal ? "/owner" : "/admin";

  const hasAccess =
    session?.authenticated &&
    (isOwnerPortal
      ? session.role === "owner"
      : session.role === "staff_admin" || session.role === "owner");

  const isVerifying = !isConvexAuth || session === undefined || !session.authenticated;

  useEffect(() => {
    if (hasAccess) {
      router.replace(targetRoute);
    }
  }, [hasAccess, router, targetRoute]);

  useEffect(() => {
    if (!isVerifying) {
      return;
    }
    const timer = setTimeout(() => {
      setStalled(true);
    }, 8000);
    return () => {
      clearTimeout(timer);
      queueMicrotask(() => setStalled(false));
    };
  }, [isVerifying]);

  if (isVerifying) {
    if (stalled) {
      return (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-4 shadow-sm text-center">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              Session verification timed out
            </h2>
            <p className="text-xs text-muted-foreground">
              Could not reach the backend authorization session. Retry or sign out and sign in again.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full gap-2"
            >
              <RefreshCw className="size-4" /> Retry verification
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onSwitchAccount}
              disabled={signingOut}
              className="w-full gap-2"
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              Sign out &amp; switch account
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-10">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Verifying portal authorization…</p>
      </div>
    );
  }

  if (hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-10">
        <Loader2 className="size-6 animate-spin text-primary" />
        <p className="text-sm text-foreground font-medium">
          Authorized. Opening {isOwnerPortal ? "Owner Dashboard" : "Admin Console"}…
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6 space-y-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <Lock className="size-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            {session.role === "staff_admin" && isOwnerPortal
              ? "Staff Admin account cannot open Owner Dashboard"
              : "Signed in with a non-authorized account"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {session.role === "player" ? (
              <>
                You are currently signed in as player{" "}
                <span className="font-mono font-medium text-foreground">
                  @{session.playerUsername || session.displayName}
                </span>
                . Admin and Owner portals use dedicated non-player accounts.
              </>
            ) : session.role === "staff_admin" && isOwnerPortal ? (
              <>
                Your session (<span className="font-mono">{session.email ?? session.displayName}</span>)
                has Staff Admin access, not Owner Executive clearance.
              </>
            ) : (
              <>
                Account{" "}
                <span className="font-mono text-foreground">
                  {session.email ?? session.clerkId}
                </span>{" "}
                does not have {isOwnerPortal ? "Owner" : "Staff Admin"} permission.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-2">
        <Button onClick={onSwitchAccount} disabled={signingOut} className="w-full gap-2">
          {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
          Sign out & sign in with {isOwnerPortal ? "Owner" : "Admin"} account
        </Button>
        {session.role === "staff_admin" && isOwnerPortal && (
          <Link href="/admin" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-full gap-2")}>
            Go to Admin Console <ArrowRight className="size-4" />
          </Link>
        )}
        {session.role === "player" && (
          <Link href="/play" prefetch={false} className={cn(buttonVariants({ variant: "ghost" }), "w-full gap-2")}>
            Return to Player Lobby <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

function usePortalSessionQuery() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated: isConvexAuth } = useConvexAuth();
  const session = useQuery(api.staff.getPortalSession, isSignedIn && isConvexAuth ? {} : "skip");
  return { isConvexAuth, session };
}

export function PortalSignIn({ portal }: PortalSignInProps) {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const [signingOut, setSigningOut] = useState(false);

  const isOwnerPortal = portal === "owner";
  const targetRoute = isOwnerPortal ? "/owner" : "/admin";
  const signInPath = isOwnerPortal ? "/owner/sign-in" : "/admin/sign-in";

  const handleSwitchAccount = async () => {
    setSigningOut(true);
    try {
      await signOut({ redirectUrl: signInPath });
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo variant="emblem" />
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider",
              isOwnerPortal
                ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
            )}
          >
            {isOwnerPortal ? <Crown className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
            {isOwnerPortal ? "Executive Owner Portal" : "Staff Admin Operations"}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isOwnerPortal ? "Owner Sign In" : "Admin Sign In"}
          </h1>
          <p className="text-sm text-muted-foreground max-w-sm">
            {isOwnerPortal
              ? "Dedicated sign-in for the Platform Owner. Player accounts cannot access treasury or governance controls."
              : "Dedicated operations login for authorized Staff Admins. Separated from player profiles."}
          </p>
        </div>

        {!isLoaded ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-10">
            <Loader2 className="size-6 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Verifying portal authorization…</p>
          </div>
        ) : isSignedIn ? (
          <PortalSessionBoundary
            portalLabel={isOwnerPortal ? "Owner" : "Admin"}
            onRetry={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
            onSignOut={() => void handleSwitchAccount()}
          >
            <PortalSignedInStatus
              portal={portal}
              signingOut={signingOut}
              onSwitchAccount={() => void handleSwitchAccount()}
            />
          </PortalSessionBoundary>
        ) : (
          <div className="flex justify-center">
            <SignIn
              routing="path"
              path={signInPath}
              forceRedirectUrl={targetRoute}
              fallbackRedirectUrl={targetRoute}
              appearance={{
                variables: {
                  colorPrimary: isOwnerPortal ? "#d97706" : "#496545",
                  borderRadius: "0.75rem",
                },
                elements: {
                  rootBox: "w-full",
                  cardBox: "w-full shadow-sm border border-border rounded-2xl",
                  footerAction: "hidden",
                },
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
