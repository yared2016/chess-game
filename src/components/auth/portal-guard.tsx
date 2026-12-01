"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useClerk } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ShieldAlert, LogOut, ArrowRight, Loader2, RefreshCw } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PortalGuardProps {
  requiredRole: "admin" | "owner";
  children: (session: {
    clerkId: string;
    email?: string;
    displayName: string;
    role: "owner" | "staff_admin";
    permissions: string[];
    hasPlayerProfile: boolean;
  }) => ReactNode;
}

export function PortalGuard({ requiredRole, children }: PortalGuardProps) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { isAuthenticated: isConvexAuth } = useConvexAuth();
  const session = useQuery(api.staff.getPortalSession, isSignedIn && isConvexAuth ? {} : "skip");
  const ensureOwnerBootstrap = useMutation(api.staff.ensureOwnerBootstrap);
  const bootstrappedRef = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const [authStalled, setAuthStalled] = useState(false);

  const signInUrl = requiredRole === "owner" ? "/owner/sign-in" : "/admin/sign-in";
  const isWaitingForSession =
    !isLoaded || !isSignedIn || !isConvexAuth || session === undefined || !session.authenticated;

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace(signInUrl);
    }
  }, [isLoaded, isSignedIn, router, signInUrl]);

  useEffect(() => {
    if (!isWaitingForSession) {
      return;
    }
    const timer = setTimeout(() => {
      setAuthStalled(true);
    }, 8000);
    return () => {
      clearTimeout(timer);
      queueMicrotask(() => setAuthStalled(false));
    };
  }, [isWaitingForSession]);

  const isAuthorized = Boolean(
    session?.authenticated &&
      (requiredRole === "owner"
        ? session.role === "owner"
        : session.role === "staff_admin" || session.role === "owner"),
  );

  useEffect(() => {
    if (requiredRole === "owner" && isAuthorized && !bootstrappedRef.current) {
      bootstrappedRef.current = true;
      void ensureOwnerBootstrap({}).catch(() => undefined);
    }
  }, [requiredRole, isAuthorized, ensureOwnerBootstrap]);

  if (isWaitingForSession) {
    if (authStalled) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 text-center shadow-sm">
            <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
              <ShieldAlert className="size-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-semibold text-foreground">
                Unable to verify portal session
              </h1>
              <p className="text-xs text-muted-foreground">
                Your session took too long to synchronize with the authentication server. Retry or sign in again.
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
              {isSignedIn ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={signingOut}
                  onClick={async () => {
                    setSigningOut(true);
                    try {
                      await signOut({ redirectUrl: signInUrl });
                    } catch {
                      setSigningOut(false);
                    }
                  }}
                  className="w-full gap-2"
                >
                  <LogOut className="size-4" /> Sign out &amp; switch account
                </Button>
              ) : (
                <Link href={signInUrl} className={cn(buttonVariants({ variant: "outline" }), "w-full gap-2")}>
                  Go to Sign In <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-3">
        <Loader2 className="size-7 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          Loading {requiredRole === "owner" ? "Owner Executive Portal" : "Admin Operations Console"}…
        </p>
      </div>
    );
  }

  const hasPortalRole =
    session.role === "owner" || (requiredRole === "admin" && session.role === "staff_admin");

  if (!hasPortalRole || (session.role !== "owner" && session.role !== "staff_admin")) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <ShieldAlert className="size-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-foreground">
                {requiredRole === "owner" ? "Owner Clearance Required" : "Admin Clearance Required"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {session.role === "player" ? (
                  <>
                    You are signed in as player{" "}
                    <span className="font-mono text-foreground">
                      @{session.playerUsername || session.displayName}
                    </span>
                    . Admin and Owner workspaces cannot be opened with a player account.
                  </>
                ) : session.role === "staff_admin" && requiredRole === "owner" ? (
                  "Staff Admin accounts cannot access the Owner Executive Dashboard."
                ) : (
                  "Your current Clerk account is not authorized in staffAccounts."
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Button
              onClick={async () => {
                setSigningOut(true);
                await signOut({ redirectUrl: signInUrl });
              }}
              disabled={signingOut}
              className="w-full gap-2"
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              Sign out & use {requiredRole === "owner" ? "Owner" : "Admin"} account
            </Button>

            {session.role === "staff_admin" && requiredRole === "owner" && (
              <Link href="/admin" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-full gap-2")}>
                Open Admin Console <ArrowRight className="size-4" />
              </Link>
            )}

            {session.role === "player" && (
              <Link href="/play" prefetch={false} className={cn(buttonVariants({ variant: "ghost" }), "w-full gap-2")}>
                Return to Player Lobby <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {children({
        clerkId: session.clerkId,
        email: session.email,
        displayName: session.displayName || (session.role === "owner" ? "Platform Owner" : "Staff Admin"),
        role: session.role,
        permissions: session.permissions,
        hasPlayerProfile: session.hasPlayerProfile,
      })}
    </>
  );
}
