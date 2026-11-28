"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Landmark, Scale, Coins, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { KpiCard, StatusBadge } from "@/components/admin/ui";
import { OwnerSolvencyCard } from "@/components/admin/owner-solvency-card";
import { Button } from "@/components/ui/button";
import { formatEtb, formatSantimsToEtb, describeError } from "../format";

export function OwnerTreasurySection() {
  const stats = useQuery(api.admin.platformStats, {});
  const trialBalance = useQuery(api.financial.ledger.getTrialBalance, {});
  const gov = useQuery(api.staff.getGovernanceOverview, {});
  const seedAccounts = useMutation(api.financial.ledger.seedChartOfAccounts);
  const [seedingCoa, setSeedingCoa] = useState(false);

  const handleSeedCoa = async () => {
    setSeedingCoa(true);
    try {
      const res = await seedAccounts({});
      toast.success(`Chart of Accounts synced (${res.total} canonical accounts, ${res.newlyInserted} added).`);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setSeedingCoa(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Authoritative Revenue & Trial Balance Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Commission Earned"
          value={stats ? formatEtb(stats.totalCommissionEarned) : "—"}
          subtitle={stats ? `Pending commission: ${formatEtb(stats.pendingCommission)}` : "Loading…"}
          icon={Coins}
        />
        <KpiCard
          title="Cumulative Player Deposits"
          value={stats ? formatEtb(stats.totalDeposits) : "—"}
          subtitle={stats ? `${stats.totalUsers} registered players` : "Loading…"}
          icon={Landmark}
        />
        <KpiCard
          title="Cumulative Withdrawals"
          value={stats ? formatEtb(stats.totalWithdrawals) : "—"}
          subtitle="Completed disbursements"
          icon={Landmark}
        />
        <KpiCard
          title="GL Trial Balance"
          value={
            trialBalance
              ? trialBalance.isBalanced
                ? "BALANCED"
                : formatSantimsToEtb(trialBalance.discrepancySantims)
              : "—"
          }
          subtitle={
            trialBalance
              ? `Debits: ${formatSantimsToEtb(trialBalance.totalGlobalDebitsSantims)}`
              : "Loading GL…"
          }
          icon={Scale}
        />
      </div>

      {/* Live 105% Solvency Coverage Card + Payout Authorization */}
      <OwnerSolvencyCard />

      {/* Daily Reconciliations & GL Sync */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">Daily Financial Reconciliations</h2>
            <p className="text-xs text-muted-foreground">
              End-of-day bank + Telebirr solvency verification checkpoints.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={handleSeedCoa}
            disabled={seedingCoa}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${seedingCoa ? "animate-spin" : ""}`} />
            Verify Chart of Accounts (17 GL)
          </Button>
        </div>

        {!gov ? (
          <p className="text-xs text-muted-foreground py-6 text-center">Loading reconciliations…</p>
        ) : gov.reconciliations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No daily reconciliation snapshots recorded yet. Live GL & solvency metrics update continuously above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold text-right">Cleared Cash</th>
                  <th className="px-3 py-2 font-semibold text-right">Total Liabilities</th>
                  <th className="px-3 py-2 font-semibold text-right">Discrepancy</th>
                  <th className="px-3 py-2 font-semibold text-right">Solvency Ratio</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gov.reconciliations.map((rec) => (
                  <tr key={String(rec._id)}>
                    <td className="px-3 py-2.5 font-mono font-semibold">{rec.reconciliationDate}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatSantimsToEtb(rec.clearedCashSantims)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatSantimsToEtb(rec.totalLiabilitiesSantims)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {formatSantimsToEtb(rec.discrepancySantims)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {(rec.solvencyRatioBps / 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1">
                        {rec.status === "balanced" ? (
                          <CheckCircle2 className="size-3.5 text-emerald-500" />
                        ) : (
                          <AlertTriangle className="size-3.5 text-amber-500" />
                        )}
                        <StatusBadge status={rec.status} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
