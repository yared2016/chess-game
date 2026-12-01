import { describe, expect, test } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { as, makeTest, signUp } from "./harness.setup";

describe("Manual Receipt Verification & Financial Workflow", () => {
  async function setupAdmin(t: ReturnType<typeof makeTest>) {
    const admin = await signUp(t, "admin_verifier");
    const adminClerkId = "user_admin_verifier_test";
    await t.run(async (ctx) => {
      await ctx.db.patch(admin.id, {
        clerkId: adminClerkId,
        email: "verifier@abaychess-test.local",
        adminRole: "owner",
      });
    });
    return {
      id: admin.id,
      identity: {
        subject: adminClerkId,
        email: "verifier@abaychess-test.local",
        nickname: "admin_verifier",
        pictureUrl: "https://img.clerk.com/admin_verifier.png",
      },
    };
  }

  async function seedCompletedMatches(t: ReturnType<typeof makeTest>, playerId: Id<"players">, count = 3) {
    const opponent = await signUp(t, `opp_${Math.random().toString(36).substring(2, 7)}`);
    await t.run(async (ctx) => {
      for (let i = 0; i < count; i++) {
        await ctx.db.insert("games", {
          whiteId: playerId,
          blackId: opponent.id,
          mode: "online",
          fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          moves: ["e4", "e5", "Nf3", "Nc6"],
          pgn: "1. e4 e5 2. Nf3 Nc6",
          turn: "w",
          status: "checkmate",
          winner: "w",
          endReason: "checkmate",
          rated: true,
          undoCount: 0,
          hintsUsed: 0,
          createdAt: Date.now() - (i + 1) * 1000,
          lastMoveAt: Date.now() - (i + 1) * 1000,
        });
      }
    });
  }

  test("1. Deposit creation enters pending_review and generates unique ABAY code", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice");

    const res = await as(t, alice).mutation(api.deposits.create, {
      amount: 1000,
      paymentMethod: "telebirr",
      transactionReference: "TEL_REF_001",
      senderInfo: "Alice Doe (0911223344)",
    });

    expect(res.code).toMatch(/^ABAY-[A-Z0-9]{6}$/);
    expect(res.depositId).toBeDefined();

    const deposit = await t.run(async (ctx) => {
      return await ctx.db.get(res.depositId);
    });

    expect(deposit).not.toBeNull();
    expect(deposit?.status).toBe("pending_review");
    expect(deposit?.amount).toBe(1000);
    expect(deposit?.paymentMethod).toBe("telebirr");
    expect(deposit?.transactionReference).toBe("TEL_REF_001");
  });

  test("2. Duplicate transaction references are rejected", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");
    await seedCompletedMatches(t, alice.id, 3);

    const dep1 = await as(t, alice).mutation(api.deposits.create, {
      amount: 500,
      paymentMethod: "cbe_bank",
      transactionReference: "CBE_TX_DUP_01",
    });

    // Same user retrying their pending deposit succeeds and returns the same depositId
    const retryRes = await as(t, alice).mutation(api.deposits.create, {
      amount: 600,
      paymentMethod: "cbe_bank",
      transactionReference: "CBE_TX_DUP_01",
      senderInfo: "Updated Alice",
    });
    expect(retryRes.depositId).toBe(dep1.depositId);

    // Submitting duplicate reference by a different user must reject
    await expect(
      as(t, bob).mutation(api.deposits.create, {
        amount: 500,
        paymentMethod: "cbe_bank",
        transactionReference: "CBE_TX_DUP_01",
      })
    ).rejects.toThrow("duplicate-reference");
  });

  test("3. Admin approval credits exact deposit amount and records immutable ledger", async () => {
    const t = makeTest();
    const admin = await setupAdmin(t);
    const alice = await signUp(t, "alice");

    const depRes = await as(t, alice).mutation(api.deposits.create, {
      amount: 1000,
      paymentMethod: "telebirr",
      transactionReference: "TEL_TX_VERIFIED_1000",
    });

    // Verify wallet starts empty
    let balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(0);

    // Admin approves with verification note
    const approveRes = await as(t, admin).mutation(api.deposits.approve, {
      depositId: depRes.depositId,
      verificationNote: "Tina Verify receipt confirmed, funds in Telebirr",
    });
    expect(approveRes.success).toBe(true);

    // Wallet is credited exact 1,000 ETB (0 fee)
    balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(1000);
    expect(balance.locked).toBe(0);
    expect(balance.total).toBe(1000);

    // Deposit status updated
    const dep = await t.run(async (ctx) => {
      return await ctx.db.get(depRes.depositId);
    });
    expect(dep?.status).toBe("approved");
    expect(dep?.reviewedBy).toBe(admin.id);
    expect(dep?.verificationNote).toBe("Tina Verify receipt confirmed, funds in Telebirr");

    // Immutable ledger entry verified
    const ledger = await t.run(async (ctx) => {
      return await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", alice.id))
        .collect();
    });
    const creditEntry = ledger.find((e) => e.entryType === "deposit_credit");
    expect(creditEntry).toBeDefined();
    expect(creditEntry?.amountSantims).toBe(100000);
    expect(creditEntry?.balanceAfterSantims).toBe(100000);

    // Duplicate approval attempt must fail
    await expect(
      as(t, admin).mutation(api.deposits.approve, {
        depositId: depRes.depositId,
      })
    ).rejects.toThrow("deposit-not-pending");
  });

  test("4. Admin rejection requires reason and does not credit wallet", async () => {
    const t = makeTest();
    const admin = await setupAdmin(t);
    const bob = await signUp(t, "bob");

    const depRes = await as(t, bob).mutation(api.deposits.create, {
      amount: 750,
      paymentMethod: "cbe_birr",
      transactionReference: "CBE_BIRR_FAKE_01",
    });

    // Rejection without reason fails
    await expect(
      as(t, admin).mutation(api.deposits.reject, {
        depositId: depRes.depositId,
        reason: "   ",
      })
    ).rejects.toThrow("reason-required");

    // Reject with valid reason
    const rejectRes = await as(t, admin).mutation(api.deposits.reject, {
      depositId: depRes.depositId,
      reason: "Tina Verify flagged screenshot as altered / fake",
      verificationNote: "Digital font mismatch detected",
    });
    expect(rejectRes.success).toBe(true);

    // Wallet remains 0 ETB
    const balance = await as(t, bob).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(0);
    expect(balance.total).toBe(0);

    // Deposit status marked rejected
    const dep = await t.run(async (ctx) => {
      return await ctx.db.get(depRes.depositId);
    });
    expect(dep?.status).toBe("rejected");
    expect(dep?.rejectionReason).toBe("Tina Verify flagged screenshot as altered / fake");

    // Cannot approve an already rejected deposit
    await expect(
      as(t, admin).mutation(api.deposits.approve, {
        depositId: depRes.depositId,
      })
    ).rejects.toThrow("deposit-not-pending");
  });

  test("5. Withdrawal hold, payout completion with transfer reference, and ledger trail", async () => {
    const t = makeTest();
    const admin = await setupAdmin(t);
    const alice = await signUp(t, "alice");
    await seedCompletedMatches(t, alice.id, 3);

    // Fund alice's wallet with 1000 ETB
    const dep = await as(t, alice).mutation(api.deposits.create, {
      amount: 1000,
      paymentMethod: "telebirr",
    });
    await as(t, admin).mutation(api.deposits.approve, {
      depositId: dep.depositId,
    });

    // Payout account validation
    await expect(
      as(t, alice).mutation(api.withdrawals.request, {
        amount: 400,
        payoutMethod: "telebirr",
        payoutAccount: "   ",
      })
    ).rejects.toThrow("payout-account-required");

    // Request 400 ETB withdrawal
    const wdrRes = await as(t, alice).mutation(api.withdrawals.request, {
      amount: 400,
      payoutMethod: "telebirr",
      payoutAccount: "0911223344",
      accountHolderName: "Alice Doe",
    });
    expect(wdrRes.withdrawalId).toBeDefined();

    // Verify hold placed: 600 available, 400 locked
    let balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(600);
    expect(balance.locked).toBe(400);
    expect(balance.total).toBe(1000);

    // Completion requires transfer reference
    await expect(
      as(t, admin).mutation(api.withdrawals.complete, {
        withdrawalId: wdrRes.withdrawalId,
        transferReference: "   ",
      })
    ).rejects.toThrow("transfer-reference-required");

    // Admin executes transfer and records provider reference
    const completeRes = await as(t, admin).mutation(api.withdrawals.complete, {
      withdrawalId: wdrRes.withdrawalId,
      transferReference: "TELE_OUT_897123",
      verificationNote: "Sent via Telebirr business portal",
    });
    expect(completeRes.success).toBe(true);

    // Verify after completion: 600 available, 0 locked, total 600
    balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(600);
    expect(balance.locked).toBe(0);
    expect(balance.total).toBe(600);

    const wdr = await t.run(async (ctx) => {
      return await ctx.db.get(wdrRes.withdrawalId);
    });
    expect(wdr?.status).toBe("completed");
    expect(wdr?.transferReference).toBe("TELE_OUT_897123");
    expect(wdr?.reviewedBy).toBe(admin.id);

    // Check ledger entries: withdrawal_reserve and withdrawal_complete
    const ledger = await t.run(async (ctx) => {
      return await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", alice.id))
        .collect();
    });
    const reserve = ledger.find((e) => e.entryType === "withdrawal_reserve");
    const complete = ledger.find((e) => e.entryType === "withdrawal_complete");
    expect(reserve).toBeDefined();
    expect(complete).toBeDefined();
  });

  test("6. Withdrawal rejection releases held funds back to available balance", async () => {
    const t = makeTest();
    const admin = await setupAdmin(t);
    const alice = await signUp(t, "alice");
    await seedCompletedMatches(t, alice.id, 3);

    // Fund alice's wallet with 500 ETB
    const dep = await as(t, alice).mutation(api.deposits.create, {
      amount: 500,
      paymentMethod: "cbe_bank",
    });
    await as(t, admin).mutation(api.deposits.approve, {
      depositId: dep.depositId,
    });

    // Request 300 ETB withdrawal
    const wdrRes = await as(t, alice).mutation(api.withdrawals.request, {
      amount: 300,
      payoutMethod: "cbe_bank",
      payoutAccount: "1000123456789",
    });

    // 200 available, 300 locked
    let balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(200);
    expect(balance.locked).toBe(300);

    // Rejection without reason fails
    await expect(
      as(t, admin).mutation(api.withdrawals.reject, {
        withdrawalId: wdrRes.withdrawalId,
        reason: "",
      })
    ).rejects.toThrow("reason-required");

    // Admin rejects with valid reason
    const rejectRes = await as(t, admin).mutation(api.withdrawals.reject, {
      withdrawalId: wdrRes.withdrawalId,
      reason: "CBE account number invalid or closed",
    });
    expect(rejectRes.success).toBe(true);

    // Funds restored: 500 available, 0 locked!
    balance = await as(t, alice).query(api.wallets.getBalance, {});
    expect(balance.available).toBe(500);
    expect(balance.locked).toBe(0);
    expect(balance.total).toBe(500);

    // Withdrawal status marked rejected
    const wdr = await t.run(async (ctx) => {
      return await ctx.db.get(wdrRes.withdrawalId);
    });
    expect(wdr?.status).toBe("rejected");
    expect(wdr?.rejectionReason).toBe("CBE account number invalid or closed");

    // Reversal ledger entry present
    const ledger = await t.run(async (ctx) => {
      return await ctx.db
        .query("financialLedger")
        .withIndex("by_userId", (q) => q.eq("userId", alice.id))
        .collect();
    });
    const reversal = ledger.find((e) => e.entryType === "withdrawal_reversal");
    expect(reversal).toBeDefined();
    expect(reversal?.amountSantims).toBe(30000);
    expect(reversal?.balanceAfterSantims).toBe(50000);
    expect(reversal?.lockedAfterSantims).toBe(0);
  });

  test("7. Security boundary: Non-admin users cannot approve/reject deposits or complete/reject withdrawals", async () => {
    const t = makeTest();
    const alice = await signUp(t, "alice");
    const bob = await signUp(t, "bob");
    await seedCompletedMatches(t, alice.id, 3);

    const dep = await as(t, alice).mutation(api.deposits.create, {
      amount: 100,
      paymentMethod: "telebirr",
    });

    // Bob tries to approve or reject deposit
    await expect(
      as(t, bob).mutation(api.deposits.approve, { depositId: dep.depositId })
    ).rejects.toThrow("unauthorized-admin");
    await expect(
      as(t, bob).mutation(api.deposits.reject, {
        depositId: dep.depositId,
        reason: "Hacker attempt",
      })
    ).rejects.toThrow("unauthorized-admin");

    // Seed wallet and request withdrawal
    await t.run(async (ctx) => {
      const wallet = await ctx.db
        .query("wallets")
        .withIndex("by_userId", (q) => q.eq("userId", alice.id))
        .unique();
      if (wallet) {
        await ctx.db.patch(wallet._id, {
          availableBalance: 500,
          availableSantims: 50000,
        });
      }
    });

    const wdr = await as(t, alice).mutation(api.withdrawals.request, {
      amount: 200,
      payoutMethod: "telebirr",
      payoutAccount: "0911223344",
    });

    // Bob tries to complete or reject withdrawal
    await expect(
      as(t, bob).mutation(api.withdrawals.complete, {
        withdrawalId: wdr.withdrawalId,
        transferReference: "REF_HACK",
      })
    ).rejects.toThrow("unauthorized-admin");
    await expect(
      as(t, bob).mutation(api.withdrawals.reject, {
        withdrawalId: wdr.withdrawalId,
        reason: "Hacker attempt",
      })
    ).rejects.toThrow("unauthorized-admin");
  });

  test("8. Verify.et automated payment verification credits exact amount and blocks mismatches/duplicates", async () => {
    const prevWebhookSecret = process.env.VERIFY_ET_WEBHOOK_SECRET;
    process.env.VERIFY_ET_WEBHOOK_SECRET = "test-verify-et-webhook-secret";

    try {
      const t = makeTest();
      const alice = await signUp(t, "alice_verify_et");

      const dep = await as(t, alice).mutation(api.deposits.create, {
        amount: 1500,
        paymentMethod: "telebirr",
        transactionReference: "TX_VERIFY_ET_1001",
        verificationMethod: "verify_et",
      });

      expect(dep.depositId).toBeDefined();

      // 0a. Client call without webhookSecret is rejected (fail closed)
      await expect(
        as(t, alice).mutation(api.deposits.autoCreditVerifyEt, {
          depositId: dep.depositId,
          transactionReference: "TX_VERIFY_ET_1001",
          verifiedAmount: 1500,
          provider: "telebirr",
        })
      ).rejects.toThrow("unauthorized-server-call");

      // 0b. Wrong webhookSecret is rejected
      await expect(
        as(t, alice).mutation(api.deposits.autoCreditVerifyEt, {
          depositId: dep.depositId,
          transactionReference: "TX_VERIFY_ET_1001",
          verifiedAmount: 1500,
          provider: "telebirr",
          webhookSecret: "wrong-secret",
        })
      ).rejects.toThrow("unauthorized-server-call");

      // 0c. uploadScreenshot refuses mutating transactionReference on verify_et deposits
      await expect(
        as(t, alice).mutation(api.deposits.uploadScreenshot, {
          depositId: dep.depositId,
          transactionReference: "TX_HIJACKED_REF",
        })
      ).rejects.toThrow("cannot-modify-verify-et-reference");

      // 1. Amount mismatch throws deposit-amount-mismatch
      await expect(
        as(t, alice).mutation(api.deposits.autoCreditVerifyEt, {
          depositId: dep.depositId,
          transactionReference: "TX_VERIFY_ET_1001",
          verifiedAmount: 1400, // mismatch
          provider: "telebirr",
          webhookSecret: "test-verify-et-webhook-secret",
          clerkUserId: alice.identity.subject,
        })
      ).rejects.toThrow("deposit-amount-mismatch");

      // 2. Successful exact credit
      const creditRes = await as(t, alice).mutation(api.deposits.autoCreditVerifyEt, {
        depositId: dep.depositId,
        transactionReference: "TX_VERIFY_ET_1001",
        verifiedAmount: 1500,
        provider: "telebirr",
        senderName: "Alice Verify",
        rawVerifyData: JSON.stringify({ verified: true, bank: "telebirr" }),
        webhookSecret: "test-verify-et-webhook-secret",
        clerkUserId: alice.identity.subject,
      });

      expect(creditRes.success).toBe(true);
      expect(creditRes.amount).toBe(1500);

      // Verify wallet balance is 1500 ETB
      const balance = await as(t, alice).query(api.wallets.getBalance, {});
      expect(balance.available).toBe(1500);

      // Verify deposit document in DB
      const depDoc = await t.run(async (ctx) => {
        return await ctx.db.get(dep.depositId);
      });
      expect(depDoc?.status).toBe("approved");
      expect(depDoc?.verificationMethod).toBe("verify_et");
      expect(depDoc?.verifiedBy).toBe("verify_et");

      // 2b. Mutating uploadScreenshot on already approved deposit fails
      await expect(
        as(t, alice).mutation(api.deposits.uploadScreenshot, {
          depositId: dep.depositId,
          senderInfo: "late overwrite attempt",
        })
      ).rejects.toThrow("deposit-not-pending");

      // 3. Second call returns alreadyCredited: true idempotently
      const secondCredit = await as(t, alice).mutation(api.deposits.autoCreditVerifyEt, {
        depositId: dep.depositId,
        transactionReference: "TX_VERIFY_ET_1001",
        verifiedAmount: 1500,
        provider: "telebirr",
        webhookSecret: "test-verify-et-webhook-secret",
        clerkUserId: alice.identity.subject,
      });
      expect(secondCredit.alreadyCredited).toBe(true);

      // 4. Duplicate reference used by another player fails
      const bob = await signUp(t, "bob_verify_et");
      const bobDep = await as(t, bob).mutation(api.deposits.create, {
        amount: 1500,
        paymentMethod: "telebirr",
        transactionReference: "TX_VERIFY_ET_1001_OTHER",
        verificationMethod: "verify_et",
      });

      await expect(
        as(t, bob).mutation(api.deposits.autoCreditVerifyEt, {
          depositId: bobDep.depositId,
          transactionReference: "TX_VERIFY_ET_1001", // duplicate reference
          verifiedAmount: 1500,
          provider: "telebirr",
          webhookSecret: "test-verify-et-webhook-secret",
          clerkUserId: bob.identity.subject,
        })
      ).rejects.toThrow("duplicate-reference");

      // 5. creditVerifyEtWebhook rejects unauthorized secret
      await expect(
        t.mutation(api.deposits.creditVerifyEtWebhook, {
          transactionReference: "TX_VERIFY_ET_1001_OTHER",
          verifiedAmount: 1500,
          provider: "telebirr",
          webhookSecret: "bad-secret",
        })
      ).rejects.toThrow("unauthorized-server-call");

      // 6. prepareVerifyEtCheck rejects unauthorized owner and allows legitimate owner
      await expect(
        as(t, bob).mutation(api.deposits.prepareVerifyEtCheck, {
          depositId: dep.depositId,
        })
      ).rejects.toThrow("unauthorized-deposit");

      const prepRes = await as(t, bob).mutation(api.deposits.prepareVerifyEtCheck, {
        depositId: bobDep.depositId,
      });
      expect(prepRes).toEqual({ alreadyCredited: false, amount: 1500 });
    } finally {
      if (prevWebhookSecret === undefined) {
        delete process.env.VERIFY_ET_WEBHOOK_SECRET;
      } else {
        process.env.VERIFY_ET_WEBHOOK_SECRET = prevWebhookSecret;
      }
    }
  });
});
