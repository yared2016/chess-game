"use client";

import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  Users,
  Activity,
  Swords,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldAlert,
  MessageSquare,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { KpiCard, StatusBadge } from "@/components/admin/ui";
import { StaffQueueCard } from "@/components/admin/staff-queue-card";
import { formatEtb, formatDateTime } from "../format";

export type AdminTabId = "overview" | "finance" | "players" | "fairplay" | "feedback";

export interface AdminOverviewSectionProps {
  onNavigate: (tab: AdminTabId) => void;
  unmaskedPii: boolean;
  onTogglePii: () => Promise<void> | void;
  kpis?: FunctionReturnType<typeof api.admin.getPlatformKpis> | null;
  pendingDeposits?: FunctionReturnType<typeof api.deposits.listAdminDeposits> | null;
}

export function AdminOverviewSection({
  onNavigate,
  unmaskedPii,
  onTogglePii,
  kpis: kpisProp,
  pendingDeposits: pendingDepositsProp,
}: AdminOverviewSectionProps) {
  const kpisQuery = useQuery(
    api.admin.getPlatformKpis,
    kpisProp !== undefined ? "skip" : {},
  );
  const health = useQuery(api.admin.getSystemHealth, {});
  const activity = useQuery(api.admin.getRecentActivity, { limit: 10 });
  const live = useQuery(api.admin.getLiveMatchesAndTournaments, {});
  const pendingDepositsQuery = useQuery(
    api.deposits.listAdminDeposits,
    pendingDepositsProp !== undefined ? "skip" : { status: "pending", limit: 50 },
  );

  const kpis = kpisProp !== undefined ? (kpisProp ?? undefined) : kpisQuery;
  const pendingDeposits =
    pendingDepositsProp !== undefined
      ? (pendingDepositsProp ?? undefined)
      : pendingDepositsQuery;

  const pendingDepCount = pendingDeposits?.length ?? 0;
  const pendingWdrCount = kpis?.pendingActions.pendingWithdrawals ?? 0;
  const fairPlayCount = kpis?.pendingActions.fairPlayReports ?? 0;
  const feedbackCount = kpis?.pendingActions.userFeedback ?? 0;

  return (
    <div className="space-y-6">
      {/* Live Operational KPIs (Authoritative Convex Data Only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Registered Players"
          value={kpis ? String(kpis.totalPlayers) : "—"}
          subtitle={kpis ? `${kpis.onlineNow} online now` : "Loading…"}
          icon={Users}
        />
        <KpiCard
          title="Active Matches"
          value={kpis ? String(kpis.activeGames) : "—"}
          subtitle={kpis ? `${kpis.gamesToday} matches today` : "Loading…"}
          icon={Swords}
        />
        <KpiCard
          title="Deposits Today"
          value={kpis ? formatEtb(kpis.depositsToday) : "—"}
          subtitle={kpis ? `Escrow: ${formatEtb(kpis.lockedEscrow)}` : "Loading…"}
          icon={ArrowDownLeft}
        />
        <KpiCard
          title="Withdrawals Today"
          value={kpis ? formatEtb(kpis.withdrawalsToday) : "—"}
          subtitle={kpis ? `Reserved: ${formatEtb(kpis.pendingWithdrawalReserve)}` : "Loading…"}
          icon={ArrowUpRight}
        />
      </div>

      {/* Action Queue Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("finance")}
          className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-muted/30 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Deposits</span>
            <ArrowDownLeft className="size-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{pendingDepCount}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Review receipts & verify</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("finance")}
          className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-muted/30 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Withdrawals</span>
            <ArrowUpRight className="size-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{pendingWdrCount}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Disburse & reconcile</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("fairplay")}
          className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-muted/30 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Fair Play Reports</span>
            <ShieldAlert className="size-4 text-destructive" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{fairPlayCount}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Inspect flagged games</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("feedback")}
          className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-muted/30 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Open Feedback</span>
            <MessageSquare className="size-4 text-primary" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{feedbackCount}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Player support inbox</p>
        </button>
      </div>

      {/* Durable Queue + Platform Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <StaffQueueCard unmaskedPii={unmaskedPii} onTogglePii={onTogglePii} />
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              <h2 className="text-sm font-bold">System Health</h2>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              {health ? `${health.latency} · ${health.errorRate} err` : "Checking…"}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              { label: "Convex Engine", value: health?.convex ?? "…" },
              { label: "Database", value: health?.database ?? "…" },
              { label: "Clerk Auth", value: health?.auth ?? "…" },
              { label: "Payment Webhooks", value: health?.webhooks ?? "…" },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
              >
                <span className="text-muted-foreground">{row.label}</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-3.5" />
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Matches + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Live Active Matches</h2>
            <span className="text-xs text-muted-foreground font-mono">
              {live?.matches.length ?? 0} live
            </span>
          </div>
          {!live ? (
            <p className="text-xs text-muted-foreground py-6 text-center">Loading live matches…</p>
          ) : live.matches.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No active matches in progress right now.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {live.matches.slice(0, 8).map((m) => (
                <div key={String(m._id)} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">
                      {m.whiteName} vs {m.blackName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.timeControlKey} · {m.moveCount} moves
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={m.status} />
                    {m.stake > 0 ? (
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {formatEtb(m.stake)}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Platform Activity</h2>
            <Clock className="size-4 text-muted-foreground" />
          </div>
          {!activity ? (
            <p className="text-xs text-muted-foreground py-6 text-center">Loading activity…</p>
          ) : activity.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">No recent events recorded.</p>
          ) : (
            <div className="divide-y divide-border">
              {activity.map((item, idx: number) => (
                <div key={item.id ?? idx} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{item.title}</p>
                    {item.description && (
                      <p className="text-[11px] text-muted-foreground truncate">{item.description}</p>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 font-mono">
                    {formatDateTime(item.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
