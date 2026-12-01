"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  LayoutDashboard,
  Landmark,
  Users,
  ShieldAlert,
  MessageSquare,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PortalGuard } from "@/components/auth/portal-guard";
import { AdminFairPlayTab } from "@/components/admin/admin-fair-play-tab";
import { AdminFeedbackTab } from "@/components/admin/admin-feedback-tab";
import { PlayerDetailDrawer } from "@/components/admin/drawers";
import { PortalShell, type PortalNavItem } from "./portal-shell";
import { AdminOverviewSection, type AdminTabId } from "./admin/admin-overview-section";
import { AdminFinanceOpsSection } from "./admin/admin-finance-ops-section";
import { AdminPlayersSection } from "./admin/admin-players-section";

export interface AdminPortalProps {
  session: {
    clerkId: string;
    email?: string;
    displayName: string;
    role: "owner" | "staff_admin";
    permissions: string[];
    hasPlayerProfile: boolean;
  };
}

export function AdminPortal({ session }: AdminPortalProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [unmaskedPii, setUnmaskedPii] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<Id<"players"> | null>(null);

  const kpis = useQuery(api.admin.getPlatformKpis, {});
  const pendingDeposits = useQuery(api.deposits.listAdminDeposits, { status: "pending", limit: 50 });
  const logPiiAccess = useMutation(api.staff.logPiiAccess);

  const handleTogglePii = async () => {
    const nextUnmask = !unmaskedPii;
    await logPiiAccess({
      unmask: nextUnmask,
      context: `Admin portal tab=${activeTab}`,
    });
    setUnmaskedPii(nextUnmask);
  };

  const financePendingCount =
    (pendingDeposits?.length ?? 0) + (kpis?.pendingActions.pendingWithdrawals ?? 0);

  const navItems: PortalNavItem<AdminTabId>[] = [
    {
      id: "overview",
      label: "Operations Overview",
      icon: <LayoutDashboard className="size-4" />,
    },
    {
      id: "finance",
      label: "Finance Operations",
      icon: <Landmark className="size-4" />,
      badge: financePendingCount,
    },
    {
      id: "players",
      label: "Players & Wallets",
      icon: <Users className="size-4" />,
    },
    {
      id: "fairplay",
      label: "Fair Play",
      icon: <ShieldAlert className="size-4" />,
      badge: kpis?.pendingActions.fairPlayReports ?? 0,
    },
    {
      id: "feedback",
      label: "Support & Feedback",
      icon: <MessageSquare className="size-4" />,
      badge: kpis?.pendingActions.userFeedback ?? 0,
    },
  ];

  return (
    <>
      <PortalShell
        portal="admin"
        title="Abay Chess Admin"
        subtitle="Operations Console"
        session={session}
        navItems={navItems}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      >
        {activeTab === "overview" && (
          <AdminOverviewSection
            onNavigate={setActiveTab}
            unmaskedPii={unmaskedPii}
            onTogglePii={handleTogglePii}
            kpis={kpis ?? null}
            pendingDeposits={pendingDeposits ?? null}
          />
        )}

        {activeTab === "finance" && (
          <AdminFinanceOpsSection
            unmaskedPii={unmaskedPii}
            onTogglePii={handleTogglePii}
            onInspectPlayer={(playerId) => setSelectedPlayerId(playerId)}
          />
        )}

        {activeTab === "players" && (
          <AdminPlayersSection onSelectPlayer={(playerId) => setSelectedPlayerId(playerId)} />
        )}

        {activeTab === "fairplay" && <AdminFairPlayTab />}

        {activeTab === "feedback" && <AdminFeedbackTab />}
      </PortalShell>

      <PlayerDetailDrawer
        playerId={selectedPlayerId}
        isOpen={selectedPlayerId !== null}
        onClose={() => setSelectedPlayerId(null)}
      />
    </>
  );
}

export function ProtectedAdminPortal() {
  return (
    <PortalGuard requiredRole="admin">
      {(session) => <AdminPortal session={session} />}
    </PortalGuard>
  );
}
