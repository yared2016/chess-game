// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  closedNotificationMessage,
  formatNotificationCountdown,
  getEffectiveNotificationState,
  type NotificationWithResolution,
} from "../notifications-ui";

const NOTIF_ID = "notif_1" as Id<"notifications">;
const CHALLENGE_ID = "chal_1" as Id<"challenges">;

describe("Notification client expiration & status resolution helpers", () => {
  it("flips pending challenge/rematch notifications past expiresAt to expired immediately", () => {
    const expiresAt = 1_700_000_600_000;
    const notif: NotificationWithResolution = {
      _id: NOTIF_ID,
      type: "rematch_received",
      title: "Rematch Challenge!",
      message: "alice offered a rematch",
      link: "/game/g1?rematch=chal_1",
      read: false,
      createdAt: expiresAt - 600_000,
      resolved: {
        kind: "rematch",
        status: "pending",
        statusLabel: "Rematch Pending",
        actionable: true,
        href: "/game/g1?rematch=chal_1",
        ctaLabel: "Respond",
        expiresAt,
        challengeId: CHALLENGE_ID,
        gameId: null,
        parentGameId: null,
        friendshipId: null,
        stake: 50,
        timeControlKey: "blitz_5_0",
        isIncomingChallenge: true,
        isIncomingFriendRequest: false,
      },
    };

    const beforeExpiry = getEffectiveNotificationState(notif, expiresAt - 45_000);
    expect(beforeExpiry.status).toBe("pending");
    expect(beforeExpiry.actionable).toBe(true);
    expect(beforeExpiry.isIncomingChallenge).toBe(true);
    expect(formatNotificationCountdown(expiresAt, expiresAt - 45_000)).toBe("Expires in 45s");

    const afterExpiry = getEffectiveNotificationState(notif, expiresAt + 1_000);
    expect(afterExpiry.status).toBe("expired");
    expect(afterExpiry.statusLabel).toBe("Expired");
    expect(afterExpiry.actionable).toBe(false);
    expect(afterExpiry.href).toBeNull();
    expect(afterExpiry.isIncomingChallenge).toBe(false);
    expect(closedNotificationMessage(afterExpiry)).toContain("rematch request has expired");
    expect(formatNotificationCountdown(expiresAt, expiresAt + 1_000)).toBe("Expired");
  });

  it("formats minute-second countdown cleanly and preserves terminal status messages", () => {
    const expiresAt = 2_000_000_000;
    expect(formatNotificationCountdown(expiresAt, expiresAt - 125_000)).toBe("Expires in 2m 05s");
    expect(
      closedNotificationMessage({
        kind: "challenge",
        status: "declined",
        statusLabel: "Declined",
        actionable: false,
        href: null,
        ctaLabel: null,
        expiresAt: null,
        challengeId: null,
        gameId: null,
        parentGameId: null,
        friendshipId: null,
        stake: null,
        timeControlKey: null,
        isIncomingChallenge: false,
        isIncomingFriendRequest: false,
      }),
    ).toContain("declined");
  });
});
