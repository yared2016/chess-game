"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { CheckCircle2, XCircle, Loader2, Receipt } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { StatusBadge } from "@/components/admin/ui";
import { TransactionDetailDrawer } from "@/components/admin/drawers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatSantimsToEtb, formatEtb, formatDateTime, describeError } from "../format";
import { useCursorPagination } from "@/hooks/use-cursor-pagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

interface OwnerPayoutRow {
  _id: string;
  payoutId: string;
  destinationAccount: string;
  requestedAmountSantims: number;
  postPayoutSolvencyBps: number;
  status: string;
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

export function OwnerPayoutsSection() {
  const payoutsPagination = useCursorPagination("owner-payouts");
  const txPagination = useCursorPagination("owner-ledger-stream");
  const payoutsPage = useQuery(api.staff.listOwnerPayoutsPaginated, {
    cursor: payoutsPagination.cursor,
    page: payoutsPagination.page,
    pageSize: 10,
  });
  const txPage = useQuery(api.admin.getUnifiedTransactionsPaginated, {
    page: txPagination.page,
    pageSize: 10,
  });
  const payouts = payoutsPage?.items as OwnerPayoutRow[] | undefined;
  const txs = txPage?.items as UnifiedTxRow[] | undefined;
  const payoutsMeta = payoutsPagination.bindResult(payoutsPage);
  const txMeta = txPagination.bindResult(txPage);

  const executePayout = useMutation(api.financial.ownerPayouts.executeOwnerPayoutCanonical);
  const cancelPayout = useMutation(api.financial.ownerPayouts.cancelOwnerPayoutCanonical);

  const [selectedPayout, setSelectedPayout] = useState<OwnerPayoutRow | null>(null);
  const [modalAction, setModalAction] = useState<"settle" | "cancel">("settle");
  const [paymentChannel, setPaymentChannel] = useState<"cbe_a2a" | "telebirr">("cbe_a2a");
  const [voucherRef, setVoucherRef] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);

  const [selectedTx, setSelectedTx] = useState<UnifiedTxRow | null>(null);

  const handlePayoutConfirm = async () => {
    if (!selectedPayout) return;
    setBusy(true);
    try {
      if (modalAction === "settle") {
        if (!voucherRef.trim()) {
          toast.error("Bank voucher reference is required.");
          setBusy(false);
          return;
        }
        await executePayout({
          payoutId: selectedPayout.payoutId,
          paymentChannel,
          bankStatementReference: voucherRef.trim(),
        });
        toast.success(`Owner payout ${selectedPayout.payoutId} settled cleanly.`);
      } else {
        if (!cancelReason.trim()) {
          toast.error("Cancellation reason is required.");
          setBusy(false);
          return;
        }
        await cancelPayout({
          payoutId: selectedPayout.payoutId,
          reason: cancelReason.trim(),
        });
        toast.success(`Owner payout ${selectedPayout.payoutId} cancelled and equity restored.`);
      }
      setSelectedPayout(null);
      setVoucherRef("");
      setCancelReason("");
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Owner Profit Distributions</h2>
            <p className="text-xs text-muted-foreground">
              Request distributions in Solvency & Treasury, then confirm bank settlement or unwind below.
            </p>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {payoutsPage?.totalCount ?? 0} requests
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Payout ID</th>
                <th className="px-4 py-3 font-semibold">Destination</th>
                <th className="px-4 py-3 font-semibold text-right">Amount</th>
                <th className="px-4 py-3 font-semibold text-right">Post-Payout Solvency</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!payouts ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading owner payouts…
                  </td>
                </tr>
              ) : payouts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No owner payouts requested yet.
                  </td>
                </tr>
              ) : (
                payouts.map((p) => (
                  <tr key={String(p._id)} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{p.payoutId}</p>
                      <p className="text-[11px] text-muted-foreground">{formatDateTime(p.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">{p.destinationAccount}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {formatSantimsToEtb(p.requestedAmountSantims)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {(p.postPayoutSolvencyBps / 100).toFixed(2)}%
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === "requested" || p.status === "approved" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            className="h-7 px-2.5 text-xs gap-1"
                            onClick={() => {
                              setSelectedPayout(p);
                              setModalAction("settle");
                              setPaymentChannel("cbe_a2a");
                              setVoucherRef("");
                            }}
                          >
                            <CheckCircle2 className="size-3.5" /> Settle
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2.5 text-xs gap-1"
                            onClick={() => {
                              setSelectedPayout(p);
                              setModalAction("cancel");
                              setCancelReason("");
                            }}
                          >
                            <XCircle className="size-3.5" /> Cancel
                          </Button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-3 border-t border-border/50">
          <PaginationControls {...payoutsMeta} />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="size-4 text-primary" />
            <h3 className="text-sm font-bold">Platform Financial Ledger Stream</h3>
          </div>
          <span className="text-xs font-mono text-muted-foreground">
            {txPage?.totalCount ?? txs?.length ?? 0} entries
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
              {!txs ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    Loading ledger…
                  </td>
                </tr>
              ) : txs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    No financial ledger transactions found.
                  </td>
                </tr>
              ) : (
                txs.map((tx, idx: number) => (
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
        <div className="px-4 pb-3 border-t border-border/50">
          <PaginationControls {...txMeta} />
        </div>
      </div>

      {selectedPayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold">
              {modalAction === "settle" ? "Confirm Owner Disbursement" : "Cancel Owner Payout"}
            </h3>
            <p className="text-xs text-muted-foreground">
              Payout <span className="font-mono font-semibold text-foreground">{selectedPayout.payoutId}</span> ·{" "}
              <span className="font-mono font-bold text-foreground">
                {formatSantimsToEtb(selectedPayout.requestedAmountSantims)}
              </span>
            </p>

            {modalAction === "settle" ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Disbursement Channel</Label>
                  <select
                    value={paymentChannel}
                    onChange={(e) => setPaymentChannel(e.target.value as "cbe_a2a" | "telebirr")}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    <option value="cbe_a2a">CBE A2A (Account 1010)</option>
                    <option value="telebirr">Telebirr (Account 1020)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Bank / CBS Voucher Reference (required)</Label>
                  <Input
                    value={voucherRef}
                    onChange={(e) => setVoucherRef(e.target.value)}
                    placeholder="Enter bank settlement reference"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label className="text-xs">Cancellation Reason (required)</Label>
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for unwinding reservation"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedPayout(null)} disabled={busy}>
                Close
              </Button>
              <Button
                size="sm"
                variant={modalAction === "settle" ? "default" : "destructive"}
                onClick={handlePayoutConfirm}
                disabled={busy}
                className="gap-1.5"
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                {modalAction === "settle" ? "Confirm Disbursed" : "Cancel & Unwind"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <TransactionDetailDrawer
        transaction={selectedTx}
        isOpen={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
      />
    </div>
  );
}
