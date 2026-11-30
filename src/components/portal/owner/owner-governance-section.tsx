"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Shield, Loader2, History } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { LegalPoliciesCard } from "@/components/admin/legal-policies-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatDateTime, describeError } from "../format";
import { useCursorPagination } from "@/hooks/use-cursor-pagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

export function OwnerGovernanceSection() {
  const gov = useQuery(api.staff.getGovernanceOverview, {});
  const auditPagination = useCursorPagination("owner-audit-logs");
  const auditPage = useQuery(api.staff.listAuditLogsPaginated, {
    cursor: auditPagination.cursor,
    page: auditPagination.page,
    pageSize: 10,
  });
  const auditLogs = auditPage?.items ?? [];
  const auditMeta = auditPagination.bindResult(auditPage);
  const updateGov = useMutation(api.staff.updateSystemGovernance);

  const [maintenanceDraft, setMaintenanceDraft] = useState<boolean | null>(null);
  const [multiplierDraft, setMultiplierDraft] = useState<string | null>(null);
  const [bufferDraft, setBufferDraft] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const sc = gov?.systemConfig;
  const maintenanceMode = maintenanceDraft ?? sc?.maintenanceMode ?? false;
  const multiplierBps = multiplierDraft ?? String(sc?.solvencyCoverageMultiplierBps ?? 10500);
  const bufferEtb = bufferDraft ?? String((sc?.operatingBufferSantims ?? 500000) / 100);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      toast.error("Provide an audit reason before changing system governance.");
      return;
    }
    setSaving(true);
    try {
      await updateGov({
        maintenanceMode,
        solvencyCoverageMultiplierBps: Number(multiplierBps) || 10500,
        operatingBufferSantims: Math.round((Number(bufferEtb) || 0) * 100),
        reason: reason.trim(),
      });
      toast.success("Platform governance configuration updated.");
      setReason("");
      setMaintenanceDraft(null);
      setMultiplierDraft(null);
      setBufferDraft(null);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="size-4 text-amber-500" />
          <div>
            <h2 className="text-sm font-bold">Root Platform Controls</h2>
            <p className="text-xs text-muted-foreground">
              Owner-only solvency floor, buffer reserve, and maintenance toggle.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-muted/25 p-4">
          <div>
            <p className="text-sm font-semibold">Platform Maintenance Mode</p>
            <p className="text-xs text-muted-foreground">
              Flags maintenance status across protected operations while keeping Owner access online.
            </p>
          </div>
          <Switch checked={maintenanceMode} onCheckedChange={setMaintenanceDraft} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Solvency Coverage Multiplier (bps, min 10000 = 100%)</Label>
            <Input
              value={multiplierBps}
              onChange={(e) => setMultiplierDraft(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Operating Cash Buffer (ETB)</Label>
            <Input
              value={bufferEtb}
              onChange={(e) => setBufferDraft(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Audit Reason *</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Monthly reserve review"
              className="text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            Apply Governance Policy
          </Button>
        </div>
      </form>

      <LegalPoliciesCard />

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" />
            <h3 className="text-sm font-bold">Immutable Governance Audit Log</h3>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {auditPage?.totalCount ?? auditLogs.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Action</th>
                <th className="px-4 py-2.5 font-semibold">Actor</th>
                <th className="px-4 py-2.5 font-semibold">Resource</th>
                <th className="px-4 py-2.5 font-semibold text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!auditPage ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                    Loading governance audit logs…
                  </td>
                </tr>
              ) : auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                    No governance audit logs yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={String(log._id)}>
                    <td className="px-4 py-2.5 font-mono font-medium">{log.action}</td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground">
                      {log.actorRole} ({log.actorId.slice(0, 12)}…)
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      {log.resourceType}:{log.resourceId}
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">
                      {formatDateTime(log.timestamp)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-3 border-t border-border/50">
          <PaginationControls {...auditMeta} />
        </div>
      </div>
    </div>
  );
}
