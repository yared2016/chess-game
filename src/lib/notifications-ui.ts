"use client";

import { useEffect, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";

export type NotificationEffectiveStatus =
  | "pending"
  | "expired"
  | "accepted"
  | "declined"
  | "cancelled"
  | "game_active"
  | "game_finished"
  | "unavailable"
  | "completed"
  | "info";

export interface NotificationResolvedMeta {
  kind: "challenge" | "rematch" | "game" | "friend_request" | "wallet" | "system";
  status: NotificationEffectiveStatus;
  statusLabel: string;
  actionable: boolean;
  href: string | null;
  ctaLabel: string | null;
  expiresAt: number | null;
  challengeId: Id<"challenges"> | null;
  gameId: Id<"games"> | null;
  parentGameId: Id<"games"> | null;
  friendshipId: Id<"friendships"> | null;
  stake: number | null;
  timeControlKey: string | null;
  isIncomingChallenge: boolean;
  isIncomingFriendRequest: boolean;
}

export interface NotificationWithResolution {
  _id: Id<"notifications">;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: number;
  resolved?: NotificationResolvedMeta;
}

export function getEffectiveNotificationState(
  notif: NotificationWithResolution,
  nowMs: number,
): NotificationResolvedMeta {
  const base: NotificationResolvedMeta = notif.resolved ?? {
    kind: "system",
    status: "info",
    statusLabel: "Update",
    actionable: Boolean(notif.link),
    href: notif.link ?? null,
    ctaLabel: notif.link ? "View Details" : null,
    expiresAt: null,
    challengeId: null,
    gameId: null,
    parentGameId: null,
    friendshipId: null,
    stake: null,
    timeControlKey: null,
    isIncomingChallenge: false,
    isIncomingFriendRequest: false,
  };

  if (base.status === "pending" && base.expiresAt != null && nowMs >= base.expiresAt) {
    return {
      ...base,
      status: "expired",
      statusLabel: "Expired",
      actionable: false,
      href: null,
      ctaLabel: null,
      isIncomingChallenge: false,
    };
  }

  return base;
}

export function formatNotificationCountdown(expiresAt: number, nowMs: number): string {
  const remainingMs = Math.max(0, expiresAt - nowMs);
  if (remainingMs <= 0) return "Expired";
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 1) {
    return `Expires in ${mins}m ${secs.toString().padStart(2, "0")}s`;
  }
  return `Expires in ${secs}s`;
}

export function closedNotificationMessage(state: NotificationResolvedMeta): string {
  switch (state.status) {
    case "expired":
      return state.kind === "rematch"
        ? "This rematch request has expired and can no longer be accepted."
        : "This game invitation has expired and can no longer be accepted.";
    case "declined":
      return state.kind === "friend_request"
        ? "This friend request was declined."
        : "This invitation was declined.";
    case "cancelled":
      return "This invitation was cancelled by the sender.";
    case "unavailable":
      return "This item or feature is no longer available.";
    default:
      return "This notification has no active destination.";
  }
}

/**
 * Ticks every second ONLY while `enabled` is true (i.e. while at least one
 * visible notification has an active expiration countdown).
 */
export function useNotificationClock(enabled: boolean): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  return nowMs;
}
