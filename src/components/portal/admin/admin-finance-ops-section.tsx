"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import {
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Receipt,
  ArrowDownLeft,
  ArrowUpRight,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { AdminFinanceTab } from "@/components/admin/admin-finance-tab";
import { StatusBadge } from "@/components/admin/ui";
import { TransactionDetailDrawer } from "@/components/admin/drawers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatEtb, formatDateTime, describeError } from "../format";
import { cn } from "@/lib/utils";
import { useCursorPagination } from "@/hooks/use-cursor-pagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

interface AdminDepositRow {
  _id: Id<"deposits">;
  userId: Id<"players">;
  username: string;
  userEmail?: string;
  code: string;
  amount: number;
  status: string;
  paymentMethod?: string;
  transactionReference?: string;
  screenshotUrl?: string | null;
  reviewerName?: string;
  createdAt: number;
}

interface AdminWithdrawalRow {
  _id: Id<"withdrawals">;
  userId: Id<"players">;
  username: string;
  amount: number;
  status: string;
  payoutMethod: string;
  payoutAccount: string;
  accountHolderName?: string;
  transferReference?: string;
  reviewerName?: string;
  createdAt: number;
}

interface UnifiedTxRow {
  id?: string;
  _id?: string;
  referenceId?: string;
  providerTxId?: string;
  username?: string;
  entryType?: string;
  type?: string;
  amountEtb?: number;
  createdAt?: number;
}

function maskPii(value: string | undefined | null, unmasked: boolean): string {
  if (!value) return "—";
  if (unmasked) return value;
  if (value.length <= 4) return "****";
  return `${value.slice(0, 2)}****${value.slice(-2)}`;
}

export interface AdminFinanceOpsSectionProps {
  unmaskedPii: boolean;
  onTogglePii: () => Promise<void> | void;
  onInspectPlayer: (playerId: Id<"players">) => void;
}

export function AdminFinanceOpsSection({
  unmaskedPii,
  onTogglePii,
  onInspectPlayer,
}: AdminFinanceOpsSectionProps) {
  const [subTab, setSubTab] = useState<"deposits" | "withdrawals" | "ledger">("deposits");
  const [statusFilter, setStatusFilter] = useState<"pending" | "all">("pending");
  const depositsPagination = useCursorPagination(`dep:${statusFilter}`);
  const withdrawalsPagination = useCursorPagination(`wdr:${statusFilter}`);
  const ledgerPagination = useCursorPagination("admin-ledger");

  const depositsPage = useQuery(api.deposits.listAdminDepositsPaginated, {
    status: statusFilter,
    cursor: depositsPagination.cursor,
    page: depositsPagination.page,
    pageSize: 10,
  });
  const withdrawalsPage = useQuery(api.withdrawals.listAdminWithdrawalsPaginated, {
    status: statusFilter,
    cursor: withdrawalsPagination.cursor,
    page: withdrawalsPagination.page,
    pageSize: 10,
  });
  const unifiedTxsPage = useQuery(
    api.admin.getUnifiedTransactionsPaginated,
    subTab === "ledger" ? { page: ledgerPagination.page, pageSize: 10 } : "skip",
  );
  const deposits = depositsPage?.items as AdminDepositRow[] | undefined;
  const withdrawals = withdrawalsPage?.items as AdminWithdrawalRow[] | undefined;
  const unifiedTxs = unifiedTxsPage?.items as UnifiedTxRow[] | undefined;
  const depositsMeta = depositsPagination.bindResult(depositsPage);
  const withdrawalsMeta = withdrawalsPagination.bindResult(withdrawalsPage);
  const ledgerMeta = ledgerPagination.bindResult(unifiedTxsPage);

  const approveDeposit = useMutation(api.deposits.approve);
  const rejectDeposit = useMutation(api.deposits.reject);
  const completeWithdrawal = useMutation(api.withdrawals.complete);
  const rejectWithdrawal = useMutation(api.withdrawals.reject);

  const [activeDeposit, setActiveDeposit] = useState<AdminDepositRow | null>(null);
  const [depositActionMode, setDepositActionMode] = useState<"approve" | "reject">("approve");
  const [depositNote, setDepositNote] = useState("");
  const [depositRef, setDepositRef] = useState("");
  const [depositReason, setDepositReason] = useState("");

  const [activeWithdrawal, setActiveWithdrawal] = useState<AdminWithdrawalRow | null>(null);
  const [wdrActionMode, setWdrActionMode] = useState<"complete" | "reject">("complete");
  const [wdrTransferRef, setWdrTransferRef] = useState("");
  const [wdrReason, setWdrReason] = useState("");
  const [wdrNote, setWdrNote] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedTx, setSelectedTx] = useState<UnifiedTxRow | null>(null);

  const handleDepositAction = async () => {
    if (!activeDeposit) return;
    setIsSubmitting(true);
    try {
      if (depositActionMode === "approve") {
        await approveDeposit({
          depositId: activeDeposit._id,
          transactionReference: depositRef.trim() || undefined,
          verificationNote: depositNote.trim() || undefined,
        });
        toast.success(`Deposit ${activeDeposit.code} approved and credited.`);
      } else {
        if (!depositReason.trim()) {
          toast.error("Rejection reason is required.");
          setIsSubmitting(false);
          return;
        }
        await rejectDeposit({
          depositId: activeDeposit._id,
          reason: depositReason.trim(),
          verificationNote: depositNote.trim() || undefined,
        });
        toast.success(`Deposit ${activeDeposit.code} rejected.`);
      }
      setActiveDeposit(null);
      setDepositNote("");
      setDepositRef("");
      setDepositReason("");
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdrawalAction = async () => {
    if (!activeWithdrawal) return;
    setIsSubmitting(true);
    try {
      if (wdrActionMode === "complete") {
        if (!wdrTransferRef.trim()) {
          toast.error("Transfer reference / bank voucher is required.");
          setIsSubmitting(false);
          return;
        }
        await completeWithdrawal({
          withdrawalId: activeWithdrawal._id,
          transferReference: wdrTransferRef.trim(),
          verificationNote: wdrNote.trim() || undefined,
        });
        toast.success("Withdrawal marked completed.");
      } else {
        if (!wdrReason.trim()) {
          toast.error("Rejection reason is required.");
          setIsSubmitting(false);
          return;
        }
        await rejectWithdrawal({
          withdrawalId: activeWithdrawal._id,
          reason: wdrReason.trim(),
          verificationNote: wdrNote.trim() || undefined,
        });
        toast.success("Withdrawal rejected and funds restored.");
      }
      setActiveWithdrawal(null);
      setWdrTransferRef("");
      setWdrReason("");
      setWdrNote("");
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          {[
            { id: "deposits", label: "Deposits Queue", icon: ArrowDownLeft },
            { id: "withdrawals", label: "Withdrawals Queue", icon: ArrowUpRight },
            { id: "ledger", label: "Wallet Controls & Ledger", icon: Receipt },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {subTab !== "ledger" && (
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1 text-xs">
              <button
                type="button"
                onClick={() => setStatusFilter("pending")}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium",
                  statusFilter === "pending" ? "bg-muted text-foreground" : "text-muted-foreground",
                )}
              >
                Pending Only
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium",
                  statusFilter === "all" ? "bg-muted text-foreground" : "text-muted-foreground",
                )}
              >
                All History
              </button>
            </div>
          )}

          <Button type="button" variant="outline" size="sm" onClick={onTogglePii} className="gap-1.5 text-xs">
            {unmaskedPii ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            {unmaskedPii ? "Mask PII" : "Unmask PII"}
          </Button>
        </div>
      </div>

      {subTab === "deposits" && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Code / Date</th>
                  <th className="px-4 py-3 font-semibold">Player</th>
                  <th className="px-4 py-3 font-semibold">Method / Ref</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!deposits ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      Loading deposits…
                    </td>
                  </tr>
                ) : deposits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No deposits matching this filter.
                    </td>
                  </tr>
                ) : (
                  deposits.map((dep) => {
                    const isPending = dep.status === "pending" || dep.status === "pending_review";
                    return (
                      <tr key={String(dep._id)} className="hover:bg-muted/20">
                        <td className="px-4 py-3">
                          <p className="font-mono font-semibold">{dep.code}</p>
                          <p className="text-[11px] text-muted-foreground">{formatDateTime(dep.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(dep.userId)}
                            className="font-medium text-primary hover:underline"
                          >
                            @{dep.username}
                          </button>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {maskPii(dep.userEmail, unmaskedPii)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="uppercase font-medium">{dep.paymentMethod ?? "manual"}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {dep.transactionReference || "No ref"}
                          </p>
                          {dep.screenshotUrl && (
                            <a
                              href={dep.screenshotUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline mt-0.5"
                            >
                              Receipt <ExternalLink className="size-3" />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold">
                          {formatEtb(dep.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={dep.status} />
                          {dep.reviewerName && (
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              By {dep.reviewerName}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isPending ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="default"
                                className="h-7 px-2.5 text-xs gap-1"
                                onClick={() => {
                                  setActiveDeposit(dep);
                                  setDepositActionMode("approve");
                                  setDepositRef(dep.transactionReference ?? "");
                                  setDepositNote("");
                                }}
                              >
                                <CheckCircle2 className="size-3.5" /> Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 px-2.5 text-xs gap-1"
                                onClick={() => {
                                  setActiveDeposit(dep);
                                  setDepositActionMode("reject");
                                  setDepositReason("");
                                  setDepositNote("");
                                }}
                              >
                                <XCircle className="size-3.5" /> Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-3 border-t border-border/50">
            <PaginationControls {...depositsMeta} />
          </div>
        </div>
      )}

      {subTab === "withdrawals" && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Player</th>
                  <th className="px-4 py-3 font-semibold">Destination</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {!withdrawals ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      Loading withdrawals…
                    </td>
                  </tr>
                ) : withdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No withdrawals matching this filter.
                    </td>
                  </tr>
                ) : (
                  withdrawals.map((w) => (
                    <tr key={String(w._id)} className="hover:bg-muted/20">
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        {formatDateTime(w.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(w.userId)}
                          className="font-medium text-primary hover:underline"
                        >
                          @{w.username}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="uppercase font-medium">{w.payoutMethod}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {maskPii(w.payoutAccount, unmaskedPii)}
                          {w.accountHolderName ? ` · ${maskPii(w.accountHolderName, unmaskedPii)}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold">
                        {formatEtb(w.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={w.status} />
                        {w.reviewerName && (
                          <p className="mt-1 text-[10px] text-muted-foreground">By {w.reviewerName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {w.status === "pending" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              className="h-7 px-2.5 text-xs gap-1"
                              onClick={() => {
                                setActiveWithdrawal(w);
                                setWdrActionMode("complete");
                                setWdrTransferRef("");
                                setWdrNote("");
                              }}
                            >
                              <CheckCircle2 className="size-3.5" /> Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2.5 text-xs gap-1"
                              onClick={() => {
                                setActiveWithdrawal(w);
                                setWdrActionMode("reject");
                                setWdrReason("");
                                setWdrNote("");
                              }}
                            >
                              <XCircle className="size-3.5" /> Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground font-mono">
                            {w.transferReference || "—"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-3 border-t border-border/50">
            <PaginationControls {...withdrawalsMeta} />
          </div>
        </div>
      )}

      {subTab === "ledger" && (
        <div className="space-y-6">
          <AdminFinanceTab />

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-bold">Recent Ledger Transactions</h3>
              <span className="text-xs text-muted-foreground font-mono">
                {unifiedTxsPage?.totalCount ?? unifiedTxs?.length ?? 0} entries
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Reference</th>
                    <th className="px-4 py-2.5 font-semibold">Player</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {!unifiedTxs ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                        Loading transactions…
                      </td>
                    </tr>
                  ) : unifiedTxs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                        No ledger transactions found.
                      </td>
                    </tr>
                  ) : (
                    unifiedTxs.map((tx, idx: number) => (
                      <tr
                        key={tx.id ?? tx._id ?? idx}
                        onClick={() => setSelectedTx(tx)}
                        className="cursor-pointer hover:bg-muted/30"
                      >
                        <td className="px-4 py-2.5 font-mono text-[11px]">
                          {tx.referenceId || tx.providerTxId || tx.id || "—"}
                        </td>
                        <td className="px-4 py-2.5 font-medium">@{tx.username ?? "unknown"}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={tx.entryType ?? tx.type ?? "tx"} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">
                          {formatEtb(tx.amountEtb ?? 0)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-muted-foreground">
                          {formatDateTime(tx.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationControls {...ledgerMeta} className="px-4 py-3 border-t border-border" />
          </div>
        </div>
      )}

      {activeDeposit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold">
              {depositActionMode === "approve" ? "Approve Deposit" : "Reject Deposit"} ·{" "}
              <span className="font-mono">{activeDeposit.code}</span>
            </h3>
            <p className="text-xs text-muted-foreground">
              Player <span className="font-semibold text-foreground">@{activeDeposit.username}</span> ·{" "}
              <span className="font-mono font-bold text-foreground">
                {formatEtb(activeDeposit.amount)}
              </span>
            </p>

            {depositActionMode === "approve" ? (
              <div className="space-y-2">
                <Label className="text-xs">Verified Bank/Provider Reference (optional)</Label>
                <Input
                  value={depositRef}
                  onChange={(e) => setDepositRef(e.target.value)}
                  placeholder="e.g. FT2619..."
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label className="text-xs">Rejection Reason (required)</Label>
                <Input
                  value={depositReason}
                  onChange={(e) => setDepositReason(e.target.value)}
                  placeholder="e.g. Screenshot mismatch or unconfirmed transfer"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs">Internal Verification Note</Label>
              <Input
                value={depositNote}
                onChange={(e) => setDepositNote(e.target.value)}
                placeholder="Optional audit note"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setActiveDeposit(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant={depositActionMode === "approve" ? "default" : "destructive"}
                onClick={handleDepositAction}
                disabled={isSubmitting}
                className="gap-1.5"
              >
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {depositActionMode === "approve" ? "Confirm Credit" : "Confirm Reject"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {activeWithdrawal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold">
              {wdrActionMode === "complete" ? "Complete Withdrawal" : "Reject & Refund Withdrawal"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Player <span className="font-semibold text-foreground">@{activeWithdrawal.username}</span> ·{" "}
              <span className="font-mono font-bold text-foreground">
                {formatEtb(activeWithdrawal.amount)}
              </span>{" "}
              to {activeWithdrawal.payoutMethod.toUpperCase()} ({activeWithdrawal.payoutAccount})
            </p>

            {wdrActionMode === "complete" ? (
              <div className="space-y-2">
                <Label className="text-xs">Bank / Telebirr Transfer Reference (required)</Label>
                <Input
                  value={wdrTransferRef}
                  onChange={(e) => setWdrTransferRef(e.target.value)}
                  placeholder="Enter bank or Telebirr disbursement reference"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label className="text-xs">Rejection Reason (required)</Label>
                <Input
                  value={wdrReason}
                  onChange={(e) => setWdrReason(e.target.value)}
                  placeholder="Reason shown to player"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs">Verification Note</Label>
              <Input
                value={wdrNote}
                onChange={(e) => setWdrNote(e.target.value)}
                placeholder="Optional audit note"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setActiveWithdrawal(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant={wdrActionMode === "complete" ? "default" : "destructive"}
                onClick={handleWithdrawalAction}
                disabled={isSubmitting}
                className="gap-1.5"
              >
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {wdrActionMode === "complete" ? "Mark Completed" : "Reject & Refund"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <TransactionDetailDrawer
        transaction={selectedTx}
        isOpen={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        onInspectPlayer={(id) => onInspectPlayer(id as Id<"players">)}
      />
    </div>
  );
}
