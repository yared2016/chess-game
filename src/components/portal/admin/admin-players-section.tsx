"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { Search, ShieldAlert, Wallet } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { StatusBadge } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { formatEtb } from "../format";
import { cn } from "@/lib/utils";
import { useCursorPagination } from "@/hooks/use-cursor-pagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

interface AdminPlayerRow {
  _id: Id<"players">;
  username: string;
  displayName?: string;
  email?: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  isFairPlayBanned?: boolean;
  wallet: {
    availableBalance: number;
    lockedBalance: number;
    status: string;
    depositsRestricted: boolean;
    stakingRestricted: boolean;
    withdrawalsRestricted: boolean;
  };
}

export interface AdminPlayersSectionProps {
  onSelectPlayer: (playerId: Id<"players">) => void;
}

export function AdminPlayersSection({ onSelectPlayer }: AdminPlayersSectionProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "frozen" | "banned">("all");

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const t = setTimeout(() => setDebouncedSearch(trimmed), 200);
    return () => clearTimeout(t);
  }, [search, debouncedSearch]);

  const pagination = useCursorPagination(`${filter}:${debouncedSearch}`);
  const playersPage = useQuery(api.admin.searchPlayersPaginated, {
    query: debouncedSearch || undefined,
    statusFilter: filter,
    page: pagination.page,
    pageSize: 10,
  });

  const players: AdminPlayerRow[] = (playersPage?.items ?? []) as AdminPlayerRow[];
  const result = playersPage;
  const pageMeta = pagination.bindResult(playersPage);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search players by username, email, phone…"
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 text-xs">
          {(["all", "active", "frozen", "banned"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={cn(
                "rounded-lg px-3 py-1.5 font-medium capitalize transition-colors",
                filter === status ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Player</th>
                <th className="px-4 py-3 font-semibold">Rating</th>
                <th className="px-4 py-3 font-semibold">Record (W/L/D)</th>
                <th className="px-4 py-3 font-semibold text-right">Available Wallet</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!result ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading players…
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No player accounts match that search.
                  </td>
                </tr>
              ) : (
                players.map((p) => (
                  <tr
                    key={String(p._id)}
                    onClick={() => onSelectPlayer(p._id)}
                    className="cursor-pointer hover:bg-muted/30"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">@{p.username}</p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {p.email || "No email"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">{p.rating}</td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">
                      {p.wins}/{p.losses}/{p.draws}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="size-3 text-muted-foreground" />
                        {formatEtb(p.wallet.availableBalance)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge status={p.wallet.status} />
                        {p.isFairPlayBanned && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[10px] font-bold">
                            <ShieldAlert className="size-3" /> Banned
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPlayer(p._id);
                        }}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 pb-3 border-t border-border/50">
          <PaginationControls {...pageMeta} />
        </div>
      </div>
    </div>
  );
}
