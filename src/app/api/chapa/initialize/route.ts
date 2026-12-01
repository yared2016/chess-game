// src/app/api/chapa/initialize/route.ts
export const dynamic = "force-dynamic";

function retiredResponse(): Response {
  return Response.json(
    {
      error: "chapa-gateway-retired",
      message: "Legacy Chapa checkout has been retired. Please use Telebirr, CBE Bank, or Verify.et.",
    },
    { status: 410 },
  );
}

export async function POST(): Promise<Response> {
  return retiredResponse();
}
