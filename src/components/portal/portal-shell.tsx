"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { UserButton, useClerk } from "@clerk/nextjs";
import { Crown, ShieldCheck, LogOut, Menu, X, ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PortalNavItem<T extends string = string> {
  id: T;
  label: string;
  description?: string;
  icon: ReactNode;
  badge?: number | string;
}

export interface PortalShellProps<T extends string = string> {
  portal: "admin" | "owner";
  title: string;
  subtitle: string;
  session: {
    clerkId: string;
    email?: string;
    displayName: string;
    role: "owner" | "staff_admin";
  };
  navItems: PortalNavItem<T>[];
  activeTab: T;
  onSelectTab: (tab: T) => void;
  headerBanner?: ReactNode;
  children: ReactNode;
}

export function PortalShell<T extends string>({
  portal,
  title,
  subtitle,
  session,
  navItems,
  activeTab,
  onSelectTab,
  headerBanner,
  children,
}: PortalShellProps<T>) {
  const { signOut } = useClerk();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isOwnerPortal = portal === "owner";
  const signInRedirect = isOwnerPortal ? "/owner/sign-in" : "/admin/sign-in";

  const handleSelect = (id: T) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center gap-3 px-2 pt-1">
          <BrandLogo variant="emblem" />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-foreground truncate">{title}</p>
            <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>
          </div>
        </div>

        <nav className="space-y-1" aria-label={`${title} navigation`}>
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={cn(
                  "w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors",
                  active
                    ? isOwnerPortal
                      ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-semibold"
                      : "bg-primary/12 text-primary border border-primary/25 font-semibold"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground border border-transparent",
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate text-sm">{item.label}</span>
                </span>
                {item.badge !== undefined && Number(item.badge) > 0 && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                      isOwnerPortal
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        : "bg-primary/15 text-primary",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        {session.role === "owner" && (
          <Link
            href={isOwnerPortal ? "/admin" : "/owner"}
            prefetch={false}
            className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <span>{isOwnerPortal ? "Open Staff Admin Console" : "Back to Owner Dashboard"}</span>
            <ArrowUpRight className="size-3.5" />
          </Link>
        )}

        <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                session.role === "owner"
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
              )}
            >
              {session.role === "owner" ? <Crown className="size-3" /> : <ShieldCheck className="size-3" />}
              {session.role === "owner" ? "Owner" : "Staff Admin"}
            </span>
            <UserButton />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{session.displayName}</p>
            {session.email && (
              <p className="text-[11px] text-muted-foreground font-mono truncate">{session.email}</p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full h-8 text-xs gap-1.5"
            onClick={() => void signOut({ redirectUrl: signInRedirect })}
          >
            <LogOut className="size-3.5" /> Sign Out
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-68 shrink-0 flex-col border-r border-border bg-card p-4 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-card border-r border-border p-4 h-full shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-border bg-card/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-border p-1.5 text-foreground hover:bg-muted"
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                {navItems.find((i) => i.id === activeTab)?.label ?? title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="hidden sm:inline font-mono">
              {isOwnerPortal ? "Executive Governance" : "Staff Operations"}
            </span>
          </div>
        </header>

        {headerBanner ? <div className="px-4 sm:px-6 pt-4">{headerBanner}</div> : null}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
