"use client";

import { useEffect, useRef, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  Check,
  CheckCircle2,
  XCircle,
  Swords,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  ExternalLink,
  Trash2,
  X,
  Loader2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { describeConvexError } from "@/lib/errors";
import {
  closedNotificationMessage,
  formatNotificationCountdown,
  getEffectiveNotificationState,
  useNotificationClock,
  type NotificationWithResolution,
} from "@/lib/notifications-ui";
import { cn } from "@/lib/ui";

function formatRelativeTime(timestamp: number, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay === 1) return "yesterday";
  return `${diffDay}d ago`;
}

function getNotificationIcon(type: string) {
  switch (type) {
    case "challenge_received":
    case "rematch_received":
      return <Swords className="size-4 text-primary" />;
    case "challenge_accepted":
    case "rematch_accepted":
      return <CheckCircle2 className="size-4 text-emerald-500" />;
    case "challenge_declined":
    case "rematch_declined":
    case "challenge_expired":
      return <Clock className="size-4 text-amber-500" />;
    case "deposit_submitted":
      return <ArrowDownLeft className="size-4 text-primary" />;
    case "deposit_approved":
    case "chapa_payment_verified":
      return <ArrowDownLeft className="size-4 text-emerald-500" />;
    case "deposit_rejected":
    case "chapa_payment_failed":
      return <XCircle className="size-4 text-destructive" />;
    case "withdrawal_submitted":
      return <ArrowUpRight className="size-4 text-primary" />;
    case "withdrawal_completed":
      return <ArrowUpRight className="size-4 text-emerald-500" />;
    case "withdrawal_rejected":
      return <XCircle className="size-4 text-destructive" />;
    case "friend_request":
    case "friend_accepted":
      return <Users className="size-4 text-indigo-400" />;
    default:
      return <Bell className="size-4 text-primary" />;
  }
}

function StatusPill({
  status,
  label,
  expiresAt,
  nowMs,
}: {
  status: string;
  label: string;
  expiresAt: number | null;
  nowMs: number;
}) {
  if (status === "pending" && expiresAt != null && expiresAt > nowMs) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
        <Clock className="size-2.5" />
        {formatNotificationCountdown(expiresAt, nowMs)}
      </span>
    );
  }
  if (status === "expired" || status === "declined" || status === "cancelled" || status === "unavailable") {
    return (
      <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
        {label}
      </span>
    );
  }
  if (status === "game_active") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
        {label}
      </span>
    );
  }
  if (status === "game_finished") {
    return (
      <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
        {label}
      </span>
    );
  }
  return null;
}

export function NotificationsMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<Id<"notifications"> | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { isAuthenticated } = useConvexAuth();
  const notifications = useQuery(
    api.notifications.getMyNotifications,
    isAuthenticated ? { limit: 12 } : "skip",
  );
  const unreadCount =
    useQuery(api.notifications.getUnreadCount, isAuthenticated ? {} : "skip") ?? 0;

  const openNotification = useMutation(api.notifications.openNotification);
  const respondChallenge = useMutation(api.notifications.respondToChallengeNotification);
  const respondFriend = useMutation(api.notifications.respondToFriendNotification);
  const markAllAsRead = useMutation(api.notifications.markAllAsRead);
  const clearAllNotifications = useMutation(api.notifications.clearAll);
  const deleteNotification = useMutation(api.notifications.deleteNotification);

  const hasActiveCountdown = Boolean(
    open &&
      notifications?.some(
        (n) => n.resolved?.status === "pending" && n.resolved.expiresAt != null,
      ),
  );
  const nowMs = useNotificationClock(hasActiveCountdown);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const handleNotificationClick = async (notif: NotificationWithResolution) => {
    if (busyId === notif._id) return;
    const state = getEffectiveNotificationState(notif, nowMs);

    // If client already knows it's closed/expired, mark/settle quietly without dead navigation
    if (
      state.status === "expired" ||
      state.status === "declined" ||
      state.status === "cancelled" ||
      state.status === "unavailable"
    ) {
      toast.info(closedNotificationMessage(state));
      void openNotification({ notificationId: notif._id }).catch(() => {});
      return;
    }

    setBusyId(notif._id);
    try {
      const res = await openNotification({ notificationId: notif._id });
      if (res.outcome === "ready" && res.href) {
        setOpen(false);
        router.push(res.href);
        return;
      }
      if (res.outcome === "game_finished" && res.href) {
        if (res.message) toast.info(res.message);
        setOpen(false);
        router.push(res.href);
        return;
      }
      if (res.message) {
        toast.info(res.message);
      }
    } catch (err) {
      toast.error(describeConvexError(err, "Unable to open notification."));
    } finally {
      setBusyId(null);
    }
  };

  const handleChallengeDecision = async (
    e: React.MouseEvent,
    notif: NotificationWithResolution,
    accept: boolean,
  ) => {
    e.stopPropagation();
    if (busyId === notif._id) return;
    setBusyId(notif._id);
    try {
      const res = await respondChallenge({ notificationId: notif._id, accept });
      if ((res.outcome === "accepted" || res.outcome === "game_active") && res.gameId) {
        toast.success(res.message);
        setOpen(false);
        router.push(`/game/${res.gameId}`);
        return;
      }
      if (res.outcome === "game_finished" && res.gameId) {
        toast.info(res.message);
        setOpen(false);
        router.push(`/game/${res.gameId}`);
        return;
      }
      toast.info(res.message);
    } catch (err) {
      toast.error(describeConvexError(err, "Could not process invitation."));
    } finally {
      setBusyId(null);
    }
  };

  const handleFriendDecision = async (
    e: React.MouseEvent,
    notif: NotificationWithResolution,
    accept: boolean,
  ) => {
    e.stopPropagation();
    if (busyId === notif._id) return;
    setBusyId(notif._id);
    try {
      const res = await respondFriend({ notificationId: notif._id, accept });
      toast.success(res.message);
    } catch (err) {
      toast.error(describeConvexError(err, "Could not respond to friend request."));
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllAsRead({});
    } catch {
      toast.error("Failed to mark notifications as read.");
    }
  };

  const handleClearAll = async () => {
    try {
      await clearAllNotifications({});
    } catch {
      toast.error("Failed to clear notifications.");
    }
  };

  const handleDeleteOne = async (e: React.MouseEvent, id: Id<"notifications">) => {
    e.stopPropagation();
    try {
      await deleteNotification({ notificationId: id });
    } catch {
      toast.error("Failed to dismiss notification.");
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="View notifications"
        aria-expanded={open}
        className="relative shrink-0 text-muted-foreground hover:text-foreground"
      >
        <Bell className="size-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-black text-primary-foreground shadow-xs animate-in zoom-in-75">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="fixed left-1/2 -translate-x-1/2 top-16 w-[calc(100vw-1.5rem)] max-w-sm sm:absolute sm:left-auto sm:right-0 sm:translate-x-0 sm:top-full sm:mt-2 sm:w-96 z-50 rounded-2xl border border-border bg-card p-3 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/80 px-2 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-foreground">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-extrabold text-primary">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              )}
              {notifications && notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  title="Clear all notifications"
                >
                  <Trash2 className="size-3" />
                  <span>Clear all</span>
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-border/40 py-1">
            {notifications === undefined ? (
              <div className="py-8 flex flex-col items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-5 animate-spin opacity-60" />
                <span>Loading notifications...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <Bell className="mx-auto size-7 mb-2 opacity-30" />
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => {
                const state = getEffectiveNotificationState(n, nowMs);
                const isBusy = busyId === n._id;
                const isClosed =
                  state.status === "expired" ||
                  state.status === "declined" ||
                  state.status === "cancelled" ||
                  state.status === "unavailable";

                return (
                  <div
                    key={n._id}
                    onClick={() => handleNotificationClick(n)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleNotificationClick(n);
                      }
                    }}
                    className={cn(
                      "group relative flex items-start gap-3 p-2.5 rounded-xl cursor-pointer transition-colors",
                      n.read
                        ? "hover:bg-muted/40 opacity-85"
                        : "bg-primary/5 hover:bg-primary/10 font-medium",
                      isClosed && "opacity-75",
                    )}
                  >
                    <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-background border border-border/70 shadow-xs">
                      {isBusy ? (
                        <Loader2 className="size-3.5 animate-spin text-primary" />
                      ) : (
                        getNotificationIcon(n.type)
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1 pr-5">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-bold text-foreground truncate">{n.title}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {formatRelativeTime(n.createdAt, nowMs)}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                        {n.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill
                          status={state.status}
                          label={state.statusLabel}
                          expiresAt={state.expiresAt}
                          nowMs={nowMs}
                        />
                      </div>

                      {state.status === "pending" && state.isIncomingChallenge && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <Button
                            type="button"
                            size="xs"
                            disabled={isBusy}
                            onClick={(e) => handleChallengeDecision(e, n, true)}
                            className="h-6 px-2.5 text-[11px] font-bold"
                          >
                            Accept
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={isBusy}
                            onClick={(e) => handleChallengeDecision(e, n, false)}
                            className="h-6 px-2 text-[11px]"
                          >
                            Decline
                          </Button>
                        </div>
                      )}

                      {state.status === "pending" && state.isIncomingFriendRequest && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <Button
                            type="button"
                            size="xs"
                            disabled={isBusy}
                            onClick={(e) => handleFriendDecision(e, n, true)}
                            className="h-6 px-2.5 text-[11px] font-bold"
                          >
                            <Check className="size-3 mr-1" />
                            Accept
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={isBusy}
                            onClick={(e) => handleFriendDecision(e, n, false)}
                            className="h-6 px-2 text-[11px]"
                          >
                            Decline
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 self-start">
                      {!n.read && <span className="size-2 rounded-full bg-primary mt-1" />}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteOne(e, n._id)}
                        className="p-1 rounded-md text-muted-foreground/70 hover:text-destructive hover:bg-destructive/10 sm:opacity-0 sm:group-hover:opacity-100 transition-all shrink-0 cursor-pointer"
                        title="Dismiss notification"
                        aria-label="Dismiss notification"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer View All Link */}
          <div className="border-t border-border/80 pt-2 px-1 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 transition-colors"
            >
              <span>View full notifications page</span>
              <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
