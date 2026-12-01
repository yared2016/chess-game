// src/app/api/finance/banks/route.ts — Fetch supported payout banks & mode info
import { getPaymentProvider } from "@/lib/payments/provider";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const provider = getPaymentProvider("chapa");
    const banks = await provider.getSupportedBanks();
    const isTestMode =
      process.env.CHAPA_MODE === "test" ||
      (process.env.CHAPA_SECRET_KEY || "").startsWith("CHASECK_TEST-");
    return Response.json({ banks, isTestMode });
  } catch (err) {
    console.error("[Finance Banks] Error:", err);
    return Response.json({ error: "Failed to fetch banks" }, { status: 500 });
  }
}
