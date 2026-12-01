// src/app/api/finance/webhook/verify-et/route.ts
// Authenticated asynchronous Webhook listener for Verify.et payment confirmations

import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../../../../convex/_generated/api";
import {
  getRequiredConvexUrl,
  timingSafeEqualStrings,
  verifyHmacSha256Hex,
} from "@/lib/security/server";

export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 512 * 1024;

export async function POST(request: Request): Promise<Response> {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_WEBHOOK_BYTES) {
    return new Response("Payload too large", { status: 413 });
  }

  const webhookSecret = (process.env.VERIFY_ET_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    console.error("[Verify.et Webhook] VERIFY_ET_WEBHOOK_SECRET not configured");
    return new Response("Webhook secret not configured", { status: 503 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return new Response("Payload too large", { status: 413 });
  }

  const sigHeader =
    request.headers.get("x-verify-et-signature") ||
    request.headers.get("x-webhook-signature") ||
    request.headers.get("x-signature") ||
    "";
  const secretHeader =
    request.headers.get("x-webhook-secret") ||
    (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

  const isAuthorized =
    (sigHeader.length > 0 && verifyHmacSha256Hex(rawBody, sigHeader, webhookSecret)) ||
    (secretHeader.length > 0 && timingSafeEqualStrings(secretHeader, webhookSecret));

  if (!isAuthorized) {
    console.error("[Verify.et Webhook] Rejected unauthenticated or invalid webhook request");
    return new Response("Unauthorized webhook", { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const data = (body.data as Record<string, unknown>) || body;

  const reference =
    (data.reference as string) ||
    (data.referenceNumber as string) ||
    (data.transactionNumber as string) ||
    (data.receiptNumber as string);
  const status = String(data.status || data.processingStatus || "").toLowerCase();
  const rawAmount = data.amount;
  const verifiedAmount =
    typeof rawAmount === "number" ? rawAmount : parseFloat(String(rawAmount || "0"));
  const provider = String(data.bank || data.provider || "telebirr").toLowerCase();
  const senderName =
    (data.senderName as string) ||
    (data.sender as string) ||
    (data.payerName as string);

  if (!reference || !reference.trim()) {
    return new Response("Missing reference", { status: 400 });
  }

  if (status !== "completed" && status !== "verified" && status !== "success") {
    return Response.json({ received: true, status });
  }

  if (!Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
    return new Response("Invalid verified amount", { status: 400 });
  }

  try {
    const convexUrl = getRequiredConvexUrl();
    const convex = new ConvexHttpClient(convexUrl);

    const result = await convex.mutation(api.deposits.creditVerifyEtWebhook, {
      transactionReference: reference.trim(),
      verifiedAmount,
      provider,
      senderName,
      rawVerifyData: JSON.stringify(body),
      webhookSecret,
    });

    return Response.json({ success: true, result });
  } catch (err: unknown) {
    console.error("[Verify.et Webhook] Error:", err);
    return Response.json({ error: "Webhook processing error" }, { status: 500 });
  }
}
