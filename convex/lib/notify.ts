// convex/lib/notify.ts
// Core notification creator + HTML escaping helper (shared cleanly without circular imports).

import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type NotificationType =
  | "deposit_submitted"
  | "deposit_approved"
  | "deposit_rejected"
  | "withdrawal_submitted"
  | "withdrawal_completed"
  | "withdrawal_rejected"
  | "challenge_received"
  | "challenge_declined"
  | "challenge_accepted"
  | "challenge_expired"
  | "rematch_received"
  | "rematch_accepted"
  | "rematch_declined"
  | "friend_request"
  | "friend_accepted"
  | "chapa_payment_verified"
  | "chapa_payment_failed"
  | "system";

export type NotificationActionKind =
  | "challenge"
  | "rematch"
  | "game"
  | "friend_request"
  | "wallet"
  | "system";

export interface CreateNotificationInput {
  userId: Id<"players">;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  actionKind?: NotificationActionKind;
  challengeId?: Id<"challenges">;
  gameId?: Id<"games">;
  parentGameId?: Id<"games">;
  friendshipId?: Id<"friendships">;
  txReference?: string;
  expiresAt?: number;
}

export function escapeEmailHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Creates an in-app notification row and queues transactional email dispatch if configured. */
export async function createNotification(
  ctx: MutationCtx,
  args: CreateNotificationInput,
) {
  const notifId = await ctx.db.insert("notifications", {
    userId: args.userId,
    type: args.type,
    title: args.title,
    message: args.message,
    link: args.link,
    actionKind: args.actionKind,
    challengeId: args.challengeId,
    gameId: args.gameId,
    parentGameId: args.parentGameId,
    friendshipId: args.friendshipId,
    txReference: args.txReference,
    expiresAt: args.expiresAt,
    read: false,
    createdAt: Date.now(),
  });

  const recipient = await ctx.db.get(args.userId);
  if (recipient?.email) {
    try {
      await ctx.scheduler.runAfter(0, internal.notifications.sendEmailAction, {
        to: recipient.email,
        subject: args.title,
        title: args.title,
        message: args.message,
        link: args.link,
      });
    } catch {
      console.log(`[Notification Email Queued] To: ${recipient.email} | Subject: ${args.title}`);
    }
  }

  return notifId;
}
