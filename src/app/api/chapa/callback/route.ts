// src/app/api/chapa/callback/route.ts
export const dynamic = "force-dynamic";

function retiredResponse(): Response {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Legacy Chapa callback has been retired.",
    },
    { status: 410 },
  );
}

export async function GET(): Promise<Response> {
  return retiredResponse();
}

export async function POST(): Promise<Response> {
  return retiredResponse();
}
