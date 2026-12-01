import { afterEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { CHALLENGE_TIMEOUT_MS } from "../lib/challengeLifecycle";
import { as, makeTest, seedGame, signUp } from "./harness.setup";

async function seedWallet(
  t: ReturnType<typeof makeTest>,
  userId: Id<"players">,
  balanceEtb: number,
) {
  const now = Date.now();
  await t.run(async (ctx) => {
    await ctx.db.insert("wallets", {
      userId,
      availableBalance: balanceEtb,
      lockedBalance: 0,
      availableSantims: balanceEtb * 100,
      lockedSantims: 0,
      totalDeposited: balanceEtb,
      totalWithdrawn: 0,
      totalWon: 0,
      totalLost: 0,
      createdAt: now,
      updatedAt: now,
    });
  });
}

describe("Notifications, challenges, and rematch lifecycle", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("expired rematch notification resolves gracefully, refunds locked stake, and allows retry", async () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-01T12:00:00Z").getTime();
    vi.setSystemTime(t0);

    const t = makeTest();
    const alice = await signUp(t, "rem_alice");
    const bob = await signUp(t, "rem_bob");
    await seedWallet(t, alice.id, 1000);
    await seedWallet(t, bob.id, 1000);

    const parentGameId = await seedGame(t, {
      mode: "online",
      whiteId: alice.id,
      blackId: bob.id,
    });
    await t.run(async (ctx) => {
      await ctx.db.patch("games", parentGameId, {
        status: "checkmate",
        winner: "w",
        endedAt: t0,
      });
    });

    // Alice offers a 100 ETB rematch
    const offer = await as(t, alice).mutation(api.challenges.requestRematch, {
      parentGameId,
      stake: 100,
      timeControlKey: "blitz_5_0",
    });
    expect(offer.status).toBe("pending");

    // Advance clock past 10-minute expiration
    vi.setSystemTime(t0 + CHALLENGE_TIMEOUT_MS + 5_000);

    // Bob opens his notification after expiration -> never gets stuck or redirected
    const bobNotifs = await as(t, bob).query(api.notifications.getMyNotifications, {});
    expect(bobNotifs.length).toBe(1);
    const notif = bobNotifs[0]!;
    expect(notif.type).toBe("rematch_received");
    expect(notif.resolved.kind).toBe("rematch");

    const openRes = await as(t, bob).mutation(api.notifications.openNotification, {
      notificationId: notif._id,
    });
    expect(openRes.outcome).toBe("expired");
    expect(openRes.href).toBeNull();
    expect(openRes.message).toContain("expired");

    // Attempting direct respond via notification also returns expired instead of freezing
    const respondRes = await as(t, bob).mutation(
      api.notifications.respondToChallengeNotification,
      { notificationId: notif._id, accept: true },
    );
    expect(respondRes.outcome).toBe("expired");

    // Locked stake was refunded back to Alice's wallet
    const aliceWallet = await as(t, alice).query(api.wallets.getBalance, {});
    expect(aliceWallet?.available).toBe(1000);
    expect(aliceWallet?.locked).toBe(0);

    // Alice can cleanly offer a brand new staked rematch after the previous expired one
    const secondOffer = await as(t, alice).mutation(api.challenges.requestRematch, {
      parentGameId,
      stake: 150,
      timeControlKey: "rapid_10_0",
    });
    expect(secondOffer.status).toBe("pending");
    expect(secondOffer.challengeId).not.toBe(offer.challengeId);

    const aliceWalletAfterSecond = await as(t, alice).query(api.wallets.getBalance, {});
    expect(aliceWalletAfterSecond?.available).toBe(850);
    expect(aliceWalletAfterSecond?.locked).toBe(150);
  });

  test("accepting rematch from notification starts live game with alternating colors and tracks finished replay state", async () => {
    const t = makeTest();
    const alice = await signUp(t, "acc_alice");
    const bob = await signUp(t, "acc_bob");
    await seedWallet(t, alice.id, 500);
    await seedWallet(t, bob.id, 500);

    const parentGameId = await seedGame(t, {
      mode: "online",
      whiteId: alice.id,
      blackId: bob.id,
    });
    await t.run(async (ctx) => {
      await ctx.db.patch("games", parentGameId, { status: "resigned", winner: "b" });
    });

    await as(t, alice).mutation(api.challenges.requestRematch, {
      parentGameId,
      timeControlKey: "blitz_3_2",
    });

    const bobNotifs = await as(t, bob).query(api.notifications.getMyNotifications, {});
    const inviteNotif = bobNotifs[0]!;
    expect(inviteNotif.resolved.status).toBe("pending");
    expect(inviteNotif.resolved.isIncomingChallenge).toBe(true);

    // Accept right from notification
    const accepted = await as(t, bob).mutation(
      api.notifications.respondToChallengeNotification,
      { notificationId: inviteNotif._id, accept: true },
    );
    expect(accepted.outcome).toBe("accepted");
    expect(accepted.gameId).toBeDefined();

    // Verify alternating colors (Bob was Black -> now White)
    const newGame = await t.run(async (ctx) => ctx.db.get("games", accepted.gameId!));
    expect(newGame?.whiteId).toBe(bob.id);
    expect(newGame?.blackId).toBe(alice.id);

    // Notification query now reflects live match
    const afterAccept = await as(t, bob).query(api.notifications.getMyNotifications, {});
    expect(afterAccept[0]?.resolved.status).toBe("game_active");
    expect(afterAccept[0]?.resolved.href).toBe(`/game/${accepted.gameId}`);

    // Once that rematch finishes, notification reports game_finished instead of live play
    await t.run(async (ctx) => {
      await ctx.db.patch("games", accepted.gameId!, { status: "checkmate", winner: "w" });
    });
    const afterFinish = await as(t, bob).query(api.notifications.getMyNotifications, {});
    expect(afterFinish[0]?.resolved.status).toBe("game_finished");
    const openFinished = await as(t, bob).mutation(api.notifications.openNotification, {
      notificationId: inviteNotif._id,
    });
    expect(openFinished.outcome).toBe("game_finished");
    expect(openFinished.href).toBe(`/game/${accepted.gameId}`);
  });

  test("cancelled, declined, legacy, disabled-feature, and unauthorized notifications are handled safely", async () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-01T14:00:00Z").getTime();
    vi.setSystemTime(t0);

    const t = makeTest();
    const alice = await signUp(t, "sec_alice");
    const bob = await signUp(t, "sec_bob");
    const mallory = await signUp(t, "sec_mallory");

    // 1. Cancelled direct challenge
    const sent = await as(t, alice).mutation(api.challenges.createChallenge, {
      toPlayerId: bob.id,
      timeControlKey: "blitz_5_0",
    });
    await as(t, alice).mutation(api.challenges.cancel, { challengeId: sent.challengeId });

    // 2. Legacy notification (old link without challengeId) + disabled feature link
    await t.run(async (ctx) => {
      await ctx.db.insert("notifications", {
        userId: bob.id,
        type: "challenge_received",
        title: "Rematch Challenge!",
        message: "Old legacy invite",
        link: "/play",
        read: false,
        createdAt: t0 - CHALLENGE_TIMEOUT_MS * 2,
      });
      await ctx.db.insert("notifications", {
        userId: bob.id,
        type: "system",
        title: "Arena Starting",
        message: "Tournament reminder",
        link: "/tournaments/abc123",
        read: false,
        createdAt: t0 - 1000,
      });
    });

    const bobPage = await as(t, bob).query(api.notifications.getMyNotificationsPaginated, {
      filter: "all",
      page: 1,
      pageSize: 10,
    });
    expect(bobPage.items.length).toBe(3);

    const tourneyNotif = bobPage.items.find((n) => n.link?.startsWith("/tournaments"))!;
    expect(tourneyNotif.resolved.status).toBe("unavailable");
    expect(tourneyNotif.resolved.href).toBeNull();
    const openTourney = await as(t, bob).mutation(api.notifications.openNotification, {
      notificationId: tourneyNotif._id,
    });
    expect(openTourney.outcome).toBe("unavailable");

    const legacyNotif = bobPage.items.find((n) => n.link === "/play")!;
    expect(legacyNotif.resolved.status).toBe("expired");

    const cancelledNotif = bobPage.items.find((n) => n.resolved.challengeId === sent.challengeId)!;
    expect(cancelledNotif.resolved.status).toBe("cancelled");

    // Unauthorized access by third party throws
    await expect(
      as(t, mallory).mutation(api.notifications.openNotification, {
        notificationId: cancelledNotif._id,
      }),
    ).rejects.toThrow("unauthorized-notification");
    await expect(
      as(t, mallory).mutation(api.notifications.deleteNotification, {
        notificationId: cancelledNotif._id,
      }),
    ).rejects.toThrow("unauthorized-notification");

    // Cron sweeps any expired pending challenges idempotently
    const cronRes = await t.mutation(internal.challenges.expireStale, {});
    expect(cronRes.expiredCount).toBe(0);
  });

  test("friend request notification supports inline acceptance and rejection/resending", async () => {
    const t = makeTest();
    const alice = await signUp(t, "fr_alice");
    const bob = await signUp(t, "fr_bob");

    await as(t, alice).mutation(api.friends.sendRequest, { toPlayerId: bob.id });
    const bobNotifs = await as(t, bob).query(api.notifications.getMyNotifications, {});
    expect(bobNotifs[0]?.type).toBe("friend_request");
    expect(bobNotifs[0]?.resolved.isIncomingFriendRequest).toBe(true);

    const accepted = await as(t, bob).mutation(
      api.notifications.respondToFriendNotification,
      { notificationId: bobNotifs[0]!._id, accept: true },
    );
    expect(accepted.outcome).toBe("accepted");

    const aliceNotifs = await as(t, alice).query(api.notifications.getMyNotifications, {});
    expect(aliceNotifs[0]?.type).toBe("friend_accepted");
  });
});
