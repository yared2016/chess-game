"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import {
  Vault,
  ArrowUpRight,
  UsersRound,
  CreditCard,
  Shield,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { PortalGuard } from "@/components/auth/portal-guard";
import { Button } from "@/components/ui/button";
import { PortalShell, type PortalNavItem } from "./portal-shell";
import { OwnerTreasurySection } from "./owner/owner-treasury-section";
import { OwnerPayoutsSection } from "./owner/owner-payouts-section";
import { OwnerStaffSection } from "./owner/owner-staff-section";
import { OwnerChannelsSection } from "./owner/owner-channels-section";
import { OwnerGovernanceSection } from "./owner/owner-governance-section";
import { describeError } from "./format";

export type OwnerTabId = "treasury" | "payouts" | "staff" | "channels" | "governance";

export interface OwnerPortalProps {
  session: {
    clerkId: string;
    email?: string;
    displayName: string;
    role: "owner" | "staff_admin";
    permissions: string[];
    hasPlayerProfile: boolean;
  };
}

export function OwnerPortal({ session }: OwnerPortalProps) {
  const [activeTab, setActiveTab] = useState<OwnerTabId>("treasury");
  const [detaching, setDetaching] = useState(false);

  const gov = useQuery(api.staff.getGovernanceOverview, {});
  const detachLegacy = useMutation(api.staff.detachLegacyOwnerPlayer);

  const pendingPayoutCount =
    gov?.ownerPayouts.filter(
      (p) => p.status === "requested" || p.status === "approved",
    ).length ?? 0;

  const navItems: PortalNavItem<OwnerTabId>[] = [
    {
      id: "treasury",
      label: "Solvency & Treasury",
      icon: <Vault className="size-4" />,
    },
    {
      id: "payouts",
      label: "Owner Payouts & GL",
      icon: <ArrowUpRight className="size-4" />,
      badge: pendingPayoutCount,
    },
    {
      id: "staff",
      label: "Staff & Admin Access",
      icon: <UsersRound className="size-4" />,
      badge: gov?.staffAccounts.filter((s) => s.role === "staff_admin" && s.isActive).length ?? 0,
    },
    {
      id: "channels",
      label: "Channels & Tariffs",
      icon: <CreditCard className="size-4" />,
    },
    {
      id: "governance",
      label: "Governance & Policies",
      icon: <Shield className="size-4" />,
    },
  ];

  const legacyBanner = session.hasPlayerProfile ? (
    <div className="max-w-7xl mx-auto rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="size-4 text-amber-500 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-foreground">
            Legacy player profile detected on this Owner Clerk account
          </p>
          <p className="text-muted-foreground">
            Before Admin & Owner separation, signing in created a player record under your account. You can detach it so your Owner identity has zero player profile footprint.
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={detaching}
        onClick={async () => {
          setDetaching(true);
          try {
            await detachLegacy({});
            toast.success("Legacy player profile detached cleanly.");
          } catch (err) {
            toast.error(describeError(err));
          } finally {
            setDetaching(false);
          }
        }}
        className="gap-1.5"
      >
        {detaching && <Loader2 className="size-3.5 animate-spin" />}
        Detach Legacy Player Row
      </Button>
    </div>
  ) : undefined;

  return (
    <PortalShell
      portal="owner"
      title="Abay Chess Owner"
      subtitle="Executive Treasury & Control"
      session={session}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      headerBanner={legacyBanner}
    >
      {activeTab === "treasury" && <OwnerTreasurySection />}
      {activeTab === "payouts" && <OwnerPayoutsSection />}
      {activeTab === "staff" && <OwnerStaffSection />}
      {activeTab === "channels" && <OwnerChannelsSection />}
      {activeTab === "governance" && <OwnerGovernanceSection />}
    </PortalShell>
  );
}

export function ProtectedOwnerPortal() {
  return (
    <PortalGuard requiredRole="owner">
      {(session) => <OwnerPortal session={session} />}
    </PortalGuard>
  );
}
