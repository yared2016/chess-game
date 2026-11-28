"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Sliders, CreditCard, RefreshCw, Loader2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatSantimsToEtb, describeError } from "../format";

export function OwnerChannelsSection() {
  const gov = useQuery(api.staff.getGovernanceOverview, {});
  const seedChannels = useMutation(api.financial.channels.seedPaymentChannels);
  const seedTariffs = useMutation(api.financial.tariffs.seedProviderTariffs);
  const updateChannel = useMutation(api.staff.updatePaymentChannelConfig);
  const updateFinancialRates = useMutation(api.staff.updateFinancialConfigRates);

  const [commissionDraft, setCommissionDraft] = useState<string | null>(null);
  const [depositFeeDraft, setDepositFeeDraft] = useState<string | null>(null);
  const [withdrawalFeeDraft, setWithdrawalFeeDraft] = useState<string | null>(null);
  const [minDepDraft, setMinDepDraft] = useState<string | null>(null);
  const [maxDepDraft, setMaxDepDraft] = useState<string | null>(null);
  const [minWdrDraft, setMinWdrDraft] = useState<string | null>(null);
  const [maxWdrDraft, setMaxWdrDraft] = useState<string | null>(null);
  const [savingRates, setSavingRates] = useState(false);

  const fc = gov?.financialConfig;
  const commissionBps = commissionDraft ?? String(fc?.commissionRateBasisPoints ?? 1000);
  const depositFeeBps = depositFeeDraft ?? String(fc?.depositFeeRateBasisPoints ?? 0);
  const withdrawalFeeBps = withdrawalFeeDraft ?? String(fc?.withdrawalFeeRateBasisPoints ?? 0);
  const minDepEtb = minDepDraft ?? String((fc?.minDepositSantims ?? 1000) / 100);
  const maxDepEtb = maxDepDraft ?? String((fc?.maxDepositSantims ?? 1000000) / 100);
  const minWdrEtb = minWdrDraft ?? String((fc?.minWithdrawalSantims ?? 10000) / 100);
  const maxWdrEtb = maxWdrDraft ?? String((fc?.maxWithdrawalSantims ?? 5000000) / 100);

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      await updateFinancialRates({
        commissionRateBasisPoints: Number(commissionBps) || 1000,
        depositFeeRateBasisPoints: Number(depositFeeBps) || 0,
        withdrawalFeeRateBasisPoints: Number(withdrawalFeeBps) || 0,
        minDepositSantims: Math.round((Number(minDepEtb) || 10) * 100),
        maxDepositSantims: Math.round((Number(maxDepEtb) || 10000) * 100),
        minWithdrawalSantims: Math.round((Number(minWdrEtb) || 100) * 100),
        maxWithdrawalSantims: Math.round((Number(maxWdrEtb) || 50000) * 100),
      });
      toast.success("Platform rates and limits updated.");
      setCommissionDraft(null);
      setDepositFeeDraft(null);
      setWithdrawalFeeDraft(null);
      setMinDepDraft(null);
      setMaxDepDraft(null);
      setMinWdrDraft(null);
      setMaxWdrDraft(null);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="size-4 text-primary" />
            <div>
              <h2 className="text-sm font-bold">Payment Channels Governance</h2>
              <p className="text-xs text-muted-foreground">
                Control inflow/outflow availability and single-transaction bounds per payment rail.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const res = await seedChannels({});
                toast.success(`Payment channels synced (${res.total} rails).`);
              } catch (err) {
                toast.error(describeError(err));
              }
            }}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className="size-3.5" /> Sync Default Channels
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {gov?.channels.map((ch) => (
            <div key={ch.channelKey} className="rounded-xl border border-border bg-muted/20 p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-foreground">{ch.displayName}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{ch.channelKey}</p>
                </div>
                <StatusBadge status={ch.status} />
              </div>

              <div className="space-y-1 text-[11px] text-muted-foreground font-mono">
                <p>Deposit: {formatSantimsToEtb(ch.minDepositSantims)} – {formatSantimsToEtb(ch.maxDepositSantims)}</p>
                <p>Withdraw: {formatSantimsToEtb(ch.minWithdrawalSantims)} – {formatSantimsToEtb(ch.maxWithdrawalSantims)}</p>
              </div>

              {ch.channelKey !== "cbe_birr" && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      try {
                        await updateChannel({
                          channelKey: ch.channelKey,
                          status: ch.status === "active" ? "maintenance" : "active",
                          inflowEnabled: ch.inflowEnabled,
                          outflowEnabled: ch.outflowEnabled,
                          minDepositSantims: ch.minDepositSantims,
                          maxDepositSantims: ch.maxDepositSantims,
                          minWithdrawalSantims: ch.minWithdrawalSantims,
                          maxWithdrawalSantims: ch.maxWithdrawalSantims,
                        });
                        toast.success(`Updated ${ch.channelKey} status.`);
                      } catch (err) {
                        toast.error(describeError(err));
                      }
                    }}
                  >
                    {ch.status === "active" ? "Put in Maintenance" : "Activate"}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      try {
                        await updateChannel({
                          channelKey: ch.channelKey,
                          status: ch.status,
                          inflowEnabled: ch.inflowEnabled,
                          outflowEnabled: !ch.outflowEnabled,
                          minDepositSantims: ch.minDepositSantims,
                          maxDepositSantims: ch.maxDepositSantims,
                          minWithdrawalSantims: ch.minWithdrawalSantims,
                          maxWithdrawalSantims: ch.maxWithdrawalSantims,
                        });
                        toast.success(`Updated ${ch.channelKey} payouts.`);
                      } catch (err) {
                        toast.error(describeError(err));
                      }
                    }}
                  >
                    {ch.outflowEnabled ? "Pause Payouts" : "Enable Payouts"}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSaveRates} className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="size-4 text-primary" />
          <h2 className="text-sm font-bold">Commission & Global Transaction Limits</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Match Commission (bps, 1000 = 10%)</Label>
            <Input value={commissionBps} onChange={(e) => setCommissionDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Deposit Fee (bps)</Label>
            <Input value={depositFeeBps} onChange={(e) => setDepositFeeDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Withdrawal Fee (bps)</Label>
            <Input value={withdrawalFeeBps} onChange={(e) => setWithdrawalFeeDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Min Deposit (ETB)</Label>
            <Input value={minDepEtb} onChange={(e) => setMinDepDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Max Deposit (ETB)</Label>
            <Input value={maxDepEtb} onChange={(e) => setMaxDepDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Min Withdrawal (ETB)</Label>
            <Input value={minWdrEtb} onChange={(e) => setMinWdrDraft(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Max Withdrawal (ETB)</Label>
            <Input value={maxWdrEtb} onChange={(e) => setMaxWdrDraft(e.target.value)} className="font-mono text-xs" />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={savingRates} className="gap-1.5">
            {savingRates && <Loader2 className="size-3.5 animate-spin" />}
            Save Economics Config
          </Button>
        </div>
      </form>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Provider Tariff Schedules</h3>
            <p className="text-xs text-muted-foreground">Pass-through fees & quarantine bands</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const res = await seedTariffs({});
                toast.success(`Synced ${res.totalSeeded} tariffs (${res.newlyInserted} added).`);
              } catch (err) {
                toast.error(describeError(err));
              }
            }}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className="size-3.5" /> Seed Official Tariffs
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Tariff ID</th>
                <th className="px-4 py-2.5 font-semibold">Route</th>
                <th className="px-4 py-2.5 font-semibold">Range</th>
                <th className="px-4 py-2.5 font-semibold text-right">Fixed Fee</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!gov?.tariffs.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    No provider tariffs seeded yet. Fallback verified schedules remain active.
                  </td>
                </tr>
              ) : (
                gov.tariffs.map((t) => (
                  <tr key={t.tariffId}>
                    <td className="px-4 py-2.5 font-mono font-medium">{t.tariffId}</td>
                    <td className="px-4 py-2.5">{t.route}</td>
                    <td className="px-4 py-2.5 font-mono">
                      {formatSantimsToEtb(t.minAmountSantims)} – {formatSantimsToEtb(t.maxAmountSantims)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {formatSantimsToEtb(t.fixedFeeSantims)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={t.isQuarantined ? "quarantined" : "active"} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
