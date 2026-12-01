// src/app/api/chapa/webhook/route.ts
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Legacy Chapa webhook endpoint has been retired.",
    },
    { status: 410 },
  );
}
