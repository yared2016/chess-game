// src/app/api/finance/withdrawal/verify/route.ts
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Direct Chapa transfer verification is disabled.",
    },
    { status: 410 },
  );
}
