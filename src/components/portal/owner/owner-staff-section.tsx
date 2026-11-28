"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { UserPlus, ShieldCheck, Crown, Loader2, Power } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime, describeError } from "../format";
import { cn } from "@/lib/utils";

interface StaffAccountRow {
  _id: Id<"staffAccounts">;
  clerkId: string;
  email?: string;
  displayName: string;
  role: "owner" | "staff_admin";
  permissions: string[];
  isActive: boolean;
  updatedAt: number;
}

const PERMISSION_OPTIONS = [
  { key: "approve_tier2_deposits", label: "Approve Deposits" },
  { key: "review_withdrawals", label: "Review Withdrawals" },
  { key: "freeze_wallets", label: "Freeze / Restrict Wallets" },
  { key: "view_ledger", label: "View Ledger" },
  { key: "manage_fair_play", label: "Manage Fair Play" },
  { key: "manage_feedback", label: "Manage Feedback" },
  { key: "manage_players", label: "Manage Players" },
] as const;

export function OwnerStaffSection() {
  const staff = useQuery(api.staff.listStaffAccounts, {});
  const upsertStaff = useMutation(api.staff.upsertStaffAccount);
  const toggleActive = useMutation(api.staff.setStaffAccountActive);

  const [clerkId, setClerkId] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [permissions, setPermissions] = useState<string[]>([
    "approve_tier2_deposits",
    "review_withdrawals",
    "freeze_wallets",
    "view_ledger",
    "manage_fair_play",
    "manage_feedback",
    "manage_players",
  ]);
  const [saving, setSaving] = useState(false);

  const togglePerm = (perm: string) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clerkId.trim() || !displayName.trim()) {
      toast.error("Clerk User ID and Display Name are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await upsertStaff({
        clerkId: clerkId.trim(),
        email: email.trim() || undefined,
        displayName: displayName.trim(),
        permissions,
        isActive: true,
      });
      toast.success(
        res.action === "created"
          ? "Dedicated Staff Admin created. They can sign in at /admin/sign-in."
          : "Staff Admin permissions updated.",
      );
      setClerkId("");
      setEmail("");
      setDisplayName("");
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  const loadForEdit = (member: StaffAccountRow) => {
    setClerkId(member.clerkId);
    setEmail(member.email ?? "");
    setDisplayName(member.displayName);
    setPermissions(member.permissions ?? []);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs space-y-1">
        <p className="font-semibold text-foreground">
          Dedicated Non-Player Admin Accounts
        </p>
        <p className="text-muted-foreground">
          Create a separate Clerk account for each Staff Admin (do not reuse a Player account). Paste their{" "}
          <span className="font-mono text-foreground">user_...</span> Clerk ID below so they can sign in exclusively
          through <span className="font-mono text-foreground">/admin/sign-in</span>. Existing Player IDs are rejected automatically.
        </p>
      </div>

      <form
        onSubmit={handleSaveStaff}
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="size-4 text-primary" />
          <h2 className="text-sm font-bold">Add or Update Staff Admin</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Clerk User ID *</Label>
            <Input
              value={clerkId}
              onChange={(e) => setClerkId(e.target.value)}
              placeholder="user_2abc..."
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Display Name *</Label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Finance Ops 1"
              className="text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Staff Email (optional)</Label>
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@domain.com"
              className="text-xs"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">Granted Operational Capabilities</Label>
          <div className="flex flex-wrap gap-2">
            {PERMISSION_OPTIONS.map((opt) => {
              const checked = permissions.includes(opt.key);
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => togglePerm(opt.key)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                    checked
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            Save Staff Admin
          </Button>
        </div>
      </form>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-bold">Authorized Staff & Owner Roster</h3>
          <span className="text-xs font-mono text-muted-foreground">{staff?.length ?? 0} accounts</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Account</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Permissions</th>
                <th className="px-4 py-3 font-semibold">Updated</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!staff ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading staff roster…
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No staff admins added yet. Use the form above to authorize a Staff Admin.
                  </td>
                </tr>
              ) : (
                staff.map((m) => (
                  <tr key={String(m._id)} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{m.displayName}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {m.email ? `${m.email} · ` : ""}
                        {m.clerkId}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase",
                          m.role === "owner"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : m.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-destructive/15 text-destructive",
                        )}
                      >
                        {m.role === "owner" ? <Crown className="size-3" /> : <ShieldCheck className="size-3" />}
                        {m.role === "owner" ? "Owner" : m.isActive ? "Active Admin" : "Suspended"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-md">
                        {(m.permissions ?? []).map((p) => (
                          <span
                            key={p}
                            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDateTime(m.updatedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {m.role !== "owner" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => loadForEdit(m)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant={m.isActive ? "destructive" : "default"}
                            className="h-7 px-2.5 text-xs gap-1"
                            onClick={async () => {
                              try {
                                await toggleActive({ staffAccountId: m._id, isActive: !m.isActive });
                                toast.success(m.isActive ? "Staff access suspended." : "Staff access restored.");
                              } catch (err) {
                                toast.error(describeError(err));
                              }
                            }}
                          >
                            <Power className="size-3" />
                            {m.isActive ? "Suspend" : "Activate"}
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Root Owner</span>
                      )}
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
