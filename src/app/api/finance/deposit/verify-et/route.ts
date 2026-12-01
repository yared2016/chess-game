// src/app/api/finance/deposit/verify-et/route.ts
// Server-side endpoint to verify deposits using Verify.et and auto-credit player wallets

import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import {
  verifyTransactionWithVerifyEt,
  matchSenderName,
  matchPhoneNumber,
  matchReceiver,
} from "@/lib/payments/verify-et/client";
import { getRequiredConvexUrl } from "@/lib/security/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const { userId: clerkUserId, getToken } = await auth();
  if (!clerkUserId) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const token = await getToken({ template: "convex" }).catch(() => null);
  if (!token) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const serverSecret = (
    process.env.VERIFY_ET_WEBHOOK_SECRET ||
    process.env.EVE_SERVER_SECRET ||
    ""
  ).trim();
  if (!serverSecret) {
    console.error("[Verify.et Deposit API] Missing VERIFY_ET_WEBHOOK_SECRET / EVE_SERVER_SECRET");
    return Response.json({ error: "system_misconfigured_missing_server_secret" }, { status: 503 });
  }

  let body: {
    depositId?: string;
    paymentMethod?: string;
    transactionReference?: string;
    amount?: number;
    senderName?: string;
    senderPhone?: string;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid-json" }, { status: 400 });
  }

  const { depositId, paymentMethod, transactionReference, amount, senderName, senderPhone } = body;

  if (
    !depositId ||
    !transactionReference?.trim() ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 50
  ) {
    return Response.json(
      { error: "Missing or invalid required fields (depositId, transactionReference, amount >= 50)" },
      { status: 400 },
    );
  }

  const channel = (paymentMethod || "telebirr").toLowerCase().trim();
  if (channel === "cbe_birr") {
    return Response.json(
      { error: "CBE Birr channel is disabled. Please use Telebirr or CBE Bank." },
      { status: 400 },
    );
  }

  const cleanRef = transactionReference.trim();

  try {
    const convexUrl = getRequiredConvexUrl();
    const convex = new ConvexHttpClient(convexUrl);
    convex.setAuth(token);

    // 0. Check deposit ownership, pending status, wallet state, and server rate-limit BEFORE external API call
    const prep = await convex.mutation(api.deposits.prepareVerifyEtCheck, {
      depositId: depositId as Id<"deposits">,
    });

    if (prep.alreadyCredited) {
      return Response.json({
        success: true,
        verified: true,
        status: "completed",
        depositId,
        amount: prep.amount,
        alreadyCredited: true,
      });
    }

    // 1. Call Verify.et API
    const verifyResult = await verifyTransactionWithVerifyEt({
      bank: channel,
      reference: cleanRef,
      amount: prep.amount,
      phone: senderPhone?.trim(),
      idempotencyKey: `verify_et_${depositId}_${cleanRef}`,
    });

    if (verifyResult.verified && verifyResult.status === "completed") {
      // 2. Receiver verification is enforced by default (explicit opt-out requires "false" for offline tests only)
      const ENFORCE_RECEIVER_MATCH = process.env.ENFORCE_RECEIVER_MATCH !== "false";
      if (ENFORCE_RECEIVER_MATCH) {
        const receiverCheck = matchReceiver(
          channel,
          verifyResult.receiverName,
          verifyResult.receiverAccount,
        );
        if (!receiverCheck.isMatch) {
          return Response.json(
            {
              success: false,
              verified: false,
              status: "failed",
              error:
                "Verification failed: This transfer was not sent to the official Abay Chess recipient account.",
            },
            { status: 400 },
          );
        }
      }

      // 3. Strictly validate exact net amount returned from bank against persisted deposit amount
      const verifiedNet = verifyResult.settledAmount ?? verifyResult.amount;
      if (
        !verifiedNet ||
        !Number.isFinite(verifiedNet) ||
        Math.round(verifiedNet * 100) !== Math.round(prep.amount * 100)
      ) {
        return Response.json(
          {
            success: false,
            verified: false,
            status: "failed",
            error:
              "Deposit amount mismatch. Please enter the exact deposit amount without any provider transfer fees.",
          },
          { status: 400 },
        );
      }

      // 4. Validate sender name if exposed by bank
      if (verifyResult.senderName) {
        if (!senderName || !senderName.trim()) {
          return Response.json(
            {
              success: false,
              verified: false,
              status: "failed",
              error: "Sender full name is required to verify this payment.",
            },
            { status: 400 },
          );
        }
        if (!matchSenderName(senderName, verifyResult.senderName)) {
          return Response.json(
            {
              success: false,
              verified: false,
              status: "failed",
              error: "Sender name mismatch. The name entered does not match the account holder on this bank transfer.",
            },
            { status: 400 },
          );
        }
      }

      // 5. Validate sender phone / account if exposed by bank
      if (verifyResult.senderPhone) {
        if (!senderPhone || !senderPhone.trim()) {
          return Response.json(
            {
              success: false,
              verified: false,
              status: "failed",
              error: "Sender phone number or account is required to verify this payment.",
            },
            { status: 400 },
          );
        }
        if (!matchPhoneNumber(senderPhone, verifyResult.senderPhone)) {
          return Response.json(
            {
              success: false,
              verified: false,
              status: "failed",
              error: "Sender phone number mismatch. The phone/account entered does not match the transfer record.",
            },
            { status: 400 },
          );
        }
      }

      // 6. Atomically credit wallet via verified server-only Convex mutation
      const creditRes = await convex.mutation(api.deposits.autoCreditVerifyEt, {
        depositId: depositId as Id<"deposits">,
        transactionReference: cleanRef,
        verifiedAmount: verifiedNet,
        provider: channel,
        senderName: verifyResult.senderName || senderName,
        senderPhone: verifyResult.senderPhone || senderPhone?.trim(),
        rawVerifyData: JSON.stringify(verifyResult.raw || verifyResult),
        webhookSecret: serverSecret,
        clerkUserId,
      });

      if (creditRes.alreadyCredited) {
        return Response.json(
          {
            success: false,
            verified: false,
            status: "failed",
            error: "This transaction reference has already been credited to a wallet. Each transfer can only be credited once.",
          },
          { status: 400 },
        );
      }

      return Response.json({
        success: true,
        verified: true,
        status: "completed",
        depositId,
        amount: creditRes.amount ?? prep.amount,
        alreadyCredited: creditRes.alreadyCredited ?? false,
      });
    }

    if (verifyResult.status === "processing" || verifyResult.status === "pending") {
      return Response.json({
        success: true,
        verified: false,
        status: "pending",
        message:
          verifyResult.message ||
          "Payment verification is in progress. The bank network is processing your transaction.",
      });
    }

    return Response.json(
      {
        success: false,
        verified: false,
        status: verifyResult.status || "failed",
        error:
          verifyResult.message ||
          "Could not verify transaction with Verify.et. Please check your reference number.",
      },
      { status: 400 },
    );
  } catch (err: unknown) {
    console.error("[Verify.et Deposit API] Error:", err);
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("rate-limit-exceeded")) {
      return Response.json(
        { error: "Too many verification attempts. Please wait a minute and try again." },
        { status: 429 },
      );
    }
    if (msg.includes("unauthorized-deposit") || msg.includes("deposit-not-found")) {
      return Response.json({ error: "Deposit request not found." }, { status: 404 });
    }
    return Response.json({ error: "Verification service error" }, { status: 500 });
  }
}
