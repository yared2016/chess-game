// src/components/tournaments/tournament-list.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import {
  Trophy,
  Clock,
  Zap,
  ArrowRight,
  Sparkles,
  Swords,
  Radio,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/ui";
import { useCursorPagination } from "@/hooks/use-cursor-pagination";
import { PaginationControls } from "@/components/ui/pagination-controls";

export function TournamentList() {
  const [viewMode, setViewMode] = useState<"listings" | "history">("listings");
  const [filter, setFilter] = useState<"all" | "active" | "upcoming" | "completed">("all");
  const [isGenerating, setIsGenerating] = useState(false);

  const listingsPagination = useCursorPagination(`tournaments:${filter}`);
  const historyPagination = useCursorPagination("my-tournament-history");

  const tournamentsPage = useQuery(
    api.tournaments.listTournamentsPaginated,
    viewMode === "listings"
      ? {
          status: filter === "all" ? undefined : filter,
          page: listingsPagination.page,
          pageSize: 10,
        }
      : "skip",
  );
  const myHistoryPage = useQuery(
    api.tournaments.myTournamentHistoryPaginated,
    viewMode === "history"
      ? {
          page: historyPagination.page,
          pageSize: 10,
        }
      : "skip",
  );
  const tournaments = tournamentsPage?.items;
  const listingsMeta = listingsPagination.bindResult(tournamentsPage);
  const historyMeta = historyPagination.bindResult(myHistoryPage);
  const seedMutation = useMutation(api.tournaments.seedTournaments);

  // Auto seed if empty
  useEffect(() => {
    if (
      viewMode === "listings" &&
      tournaments &&
      tournaments.length === 0 &&
      tournamentsPage?.totalCount === 0 &&
      filter === "all"
    ) {
      seedMutation({}).catch(console.error);
    }
  }, [viewMode, tournaments, tournamentsPage?.totalCount, filter, seedMutation]);

  const handleGenerateTournaments = async () => {
    setIsGenerating(true);
    try {
      await seedMutation({});
      toast.success("Live arena tournament launched! Ready to play.", { icon: "⚔️" });
    } catch (err: any) {
      toast.error(err.message || "Failed to generate tournaments");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl sm:rounded-3xl bg-card border border-border/80 p-4 sm:p-7 shadow-sm">
        <div className="space-y-1 sm:space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Trophy className="size-5 text-amber-500" />
            </div>
            <h1 className="text-lg sm:text-2xl font-black tracking-tight text-foreground">
              Abay Chess Tournaments & Arenas
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-xl">
            Compete in fast-paced Arena tournaments, earn streak bonuses, and battle for the prize pool.
          </p>
        </div>

        {/* Action & Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
          {/* Listings vs My History Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted/40 border border-border/60 w-full sm:w-auto sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => setViewMode("listings")}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center",
                viewMode === "listings"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Listings
            </button>
            <button
              type="button"
              onClick={() => setViewMode("history")}
              className={cn(
                "px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center",
                viewMode === "history"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              My History
            </button>
          </div>

          {/* Quick Generator Button */}
          <Button
            size="sm"
            onClick={handleGenerateTournaments}
            disabled={isGenerating}
            className="rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Zap className="size-3.5 text-amber-300" />
            <span>{isGenerating ? "Launching..." : "Launch Live Arena"}</span>
          </Button>

          {/* Filter Tabs: Responsive 4-Column Grid on Mobile (Zero Horizontal Scrolling) & Flex on Desktop */}
          {viewMode === "listings" && (
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-muted/40 border border-border/60 w-full sm:w-auto sm:flex sm:items-center">
              {(["all", "active", "upcoming", "completed"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={cn(
                    "px-2 sm:px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer text-center",
                    filter === tab
                      ? "bg-primary text-primary-foreground shadow-xs font-bold"
                      : "text-muted-foreground hover:text-foreground active:scale-[0.98]",
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tournament History Tab */}
      {viewMode === "history" ? (
        myHistoryPage === undefined ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-2xl bg-card/50 border border-border/50 animate-pulse" />
            ))}
          </div>
        ) : myHistoryPage.items.length === 0 ? (
          <div className="rounded-2xl sm:rounded-3xl border border-dashed border-border/80 p-8 sm:p-12 text-center space-y-3 bg-card/40">
            <Trophy className="size-10 text-muted-foreground mx-auto opacity-50" />
            <h3 className="text-base font-bold text-foreground">No Tournament History Yet</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Join any active or upcoming tournament arena to track your scores, streaks, and results here.
            </p>
            <Button
              size="sm"
              onClick={() => setViewMode("listings")}
              className="rounded-xl mt-2 font-bold cursor-pointer"
            >
              Browse Tournaments
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {myHistoryPage.items.map((h) => (
                <div
                  key={String(h.participationId)}
                  className="flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-sm hover:border-primary/40 transition-all"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider",
                          h.status === "active"
                            ? "bg-amber-500/15 text-amber-500 border border-amber-500/30"
                            : h.status === "upcoming"
                            ? "bg-blue-500/15 text-blue-500 border border-blue-500/30"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {h.status}
                      </span>
                      <span className="text-xs font-bold text-muted-foreground flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {h.timeControlKey}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-foreground tracking-tight">{h.title}</h3>
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-2.5 text-center text-xs">
                      <div>
                        <span className="block text-[10px] uppercase text-muted-foreground">Score</span>
                        <span className="font-black text-primary">{h.score} pts</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-muted-foreground">Record</span>
                        <span className="font-mono font-bold text-foreground">
                          {h.wins}W-{h.draws}D-{h.losses}L
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-muted-foreground">Games</span>
                        <span className="font-mono font-bold text-foreground">{h.gamesPlayed}</span>
                      </div>
                    </div>
                  </div>
                  <Link href={`/tournaments/${h.tournamentId}`} className="block mt-4">
                    <Button variant="secondary" className="w-full rounded-xl text-xs font-bold gap-1.5">
                      <span>View Arena</span>
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
            <PaginationControls {...historyMeta} />
          </div>
        )
      ) : tournaments === undefined ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-card/50 border border-border/50 animate-pulse" />
          ))}
        </div>
      ) : tournaments.length === 0 ? (
        <div className="rounded-2xl sm:rounded-3xl border border-dashed border-border/80 p-8 sm:p-12 text-center space-y-3 bg-card/40">
          <Trophy className="size-10 text-muted-foreground mx-auto opacity-50" />
          <h3 className="text-base font-bold text-foreground">
            No {filter !== "all" ? `${filter} ` : ""}Tournaments Found
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {filter === "active"
              ? "There is no live arena tournament currently active. Click below to launch a new live 3+0 Blitz Arena immediately!"
              : "Check back soon for upcoming arena tournaments or launch a fresh live competitive arena."}
          </p>
          <Button
            size="sm"
            disabled={isGenerating}
            onClick={handleGenerateTournaments}
            className="rounded-xl mt-2 font-bold cursor-pointer"
          >
            <Zap className="size-3.5 text-amber-300 mr-1.5" />
            <span>{isGenerating ? "Launching Arena..." : "Launch Live Arena"}</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {tournaments.map((t) => {
            const isActive = t.status === "active";
            const isUpcoming = t.status === "upcoming";

            return (
              <div
                key={t._id}
                className={cn(
                  "flex flex-col justify-between rounded-2xl sm:rounded-3xl border bg-card p-4 sm:p-5 transition-all shadow-sm hover:shadow-md hover:border-primary/40",
                  isActive && "border-amber-500/40 bg-gradient-to-br from-card to-amber-500/5",
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider",
                        isActive && "bg-amber-500/15 text-amber-500 border border-amber-500/30",
                        isUpcoming && "bg-blue-500/15 text-blue-500 border border-blue-500/30",
                        !isActive && !isUpcoming && "bg-muted text-muted-foreground",
                      )}
                    >
                      {isActive && <Radio className="size-2.5 text-amber-500 animate-pulse" />}
                      {isActive ? "Live Arena" : isUpcoming ? "Upcoming" : "Completed"}
                    </span>

                    <span className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
                      <Clock className="size-3.5" />
                      {t.timeControlKey}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-black text-foreground tracking-tight">
                      {t.title}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                      {t.description}
                    </p>
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-border/60 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-foreground">
                      <Sparkles className="size-3.5 text-amber-400" />
                      <span>{t.prizePool ? `${t.prizePool} ETB Prize` : "Open Trophy"}</span>
                    </div>

                    <div className="flex items-center gap-1 text-muted-foreground font-medium">
                      <Zap className="size-3.5 text-primary" />
                      <span>{t.durationMinutes} min format</span>
                    </div>
                  </div>

                  <Link prefetch={true} href={`/tournaments/${t._id}`} className="block">
                    <Button
                      className={cn(
                        "w-full rounded-xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer transition-all",
                        isActive && "bg-primary text-primary-foreground shadow-sm shadow-primary/20",
                      )}
                      variant={isActive ? "default" : "secondary"}
                    >
                      {isActive && <Swords className="size-3.5" />}
                      <span>
                        {isActive ? "Enter Arena" : isUpcoming ? "View & Register" : "View Standings"}
                      </span>
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
          </div>
          <PaginationControls {...listingsMeta} />
        </div>
      )}
    </div>
  );
}
