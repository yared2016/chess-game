// src/app/api/finance/webhook/chapa/route.ts — Webhook handler for Chapa payment and transfer events
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../../../../convex/_generated/api";
import { getPaymentProvider } from "@/lib/payments/provider";
import { toSantims } from "@/lib/payments/money";
import { formatChapaErrorMessage } from "@/lib/payments/chapa/adapter";
import { getRequiredConvexUrl } from "@/lib/security/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const webhookSecret = process.env.CHAPA_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    console.error("[Chapa Webhook] CHAPA_WEBHOOK_SECRET not configured");
    return new Response("Webhook secret not configured", { status: 503 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 512 * 1024) { // 512KB limit
    return new Response("Payload too large", { status: 413 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > 512 * 1024) {
    return new Response("Payload too large", { status: 413 });
  }

  const provider = getPaymentProvider("chapa");

  // 1. Strict signature verification in all environments
  const isValidSignature = provider.verifyWebhookSignature(rawBody, request.headers);
  if (!isValidSignature) {
    console.error("[Chapa Webhook] Invalid HMAC signature");
    return new Response("Invalid signature", { status: 401 });
  }

  // 2. Parse event
  const event = provider.parseWebhookEvent(rawBody);
  if (!event || !event.txRef) {
    return new Response("Missing txRef", { status: 400 });
  }

  let convex: ConvexHttpClient;
  try {
    convex = new ConvexHttpClient(getRequiredConvexUrl());
  } catch (err) {
    console.error("[Chapa Webhook] Missing Convex configuration:", err);
    return new Response("Server config error", { status: 500 });
  }

  try {
    // 3. Handle Withdrawal Transfer Webhooks (prefixed with WDR_)
    if (event.txRef.startsWith("WDR_")) {
      const transferVerify = await provider.verifyTransfer(event.txRef);
      if (transferVerify.status === "completed" || event.status === "success") {
        await convex.mutation(api.financial.withdrawals.completeWithdrawal, {
          internalTransferRef: event.txRef,
          providerTransferId: transferVerify.providerTransferId || event.providerTxId,
          webhookSecret,
        });
        console.log(`[Chapa Webhook] Successfully finalized withdrawal: ${event.txRef}`);
      } else if (
        transferVerify.status === "failed" ||
        transferVerify.status === "rejected" ||
        event.status === "failed"
      ) {
        const errorMsg = formatChapaErrorMessage(transferVerify.error) || "Transfer rejected";
        await convex.mutation(api.financial.withdrawals.failWithdrawalAndReleaseReservation, {
          internalTransferRef: event.txRef,
          failureReason: errorMsg,
          webhookSecret,
        });
        console.log(`[Chapa Webhook] Reconciled failed withdrawal: ${event.txRef}`);
      }
      return new Response("OK", { status: 200 });
    }

    // 4. Handle Deposit Payment Webhooks
    const verified = await provider.verifyPayment(event.txRef);

    if (verified.status === "success" && verified.amountEtb) {
      const verifiedSantims = toSantims(verified.amountEtb);

      await convex.mutation(api.financial.deposits.creditVerifiedDeposit, {
        internalTxRef: event.txRef,
        providerTxId: verified.providerTxId,
        verifiedAmountSantims: verifiedSantims,
        verifiedCurrency: verified.currency || "ETB",
        webhookSecret,
      });

      console.log(`[Chapa Webhook] Successfully credited deposit: ${event.txRef}`);
    }

    // Always respond 200 OK to acknowledge receipt
    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error("[Chapa Webhook] Error processing event:", err);
    // Return 200 so Chapa does not hammer retries on transient errors
    return new Response("OK", { status: 200 });
  }
}
