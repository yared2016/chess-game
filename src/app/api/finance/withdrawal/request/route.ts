// src/app/api/finance/withdrawal/request/route.ts
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Direct Chapa payout is disabled. Please submit a manual withdrawal request.",
    },
    { status: 410 },
  );
}
