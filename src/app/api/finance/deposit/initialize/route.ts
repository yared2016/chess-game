// src/app/api/finance/deposit/initialize/route.ts
export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Online Chapa checkout is disabled. Please use manual receipt verification or Verify.et.",
    },
    { status: 410 },
  );
}
