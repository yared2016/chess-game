// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware:
    () =>
    async (req: NextRequest): Promise<Response> => {
      return new Response(null, {
        status: 200,
        headers: {
          "x-middleware-override-headers": "host,x-clerk-auth-status",
          "x-middleware-request-host": req.headers.get("host") || "127.0.0.1:3000",
          "x-middleware-request-x-clerk-auth-status": "signed-out",
          "x-middleware-rewrite": `http://localhost:3000${req.nextUrl.pathname}${req.nextUrl.search}`,
        },
      });
    },
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) => {
    const pathname = req.nextUrl.pathname;
    return patterns.some((pattern) => {
      const prefix = pattern.replace(/\(\.\*\)$/, "");
      return pathname === prefix || pathname.startsWith(`${prefix}/`);
    });
  },
}));

import proxy, { normalizeMiddlewareResponse } from "@/proxy";

describe("src/proxy", () => {
  it("converts same-path Clerk self-rewrites into x-middleware-next without losing Clerk headers", () => {
    const req = new NextRequest("http://localhost:3000/owner/sign-in", {
      headers: { host: "127.0.0.1:3000" },
    });
    const clerkRes = new Response(null, {
      status: 200,
      headers: {
        "x-middleware-rewrite": "http://localhost:3000/owner/sign-in",
        "x-middleware-override-headers": "x-clerk-auth-status",
        "x-middleware-request-x-clerk-auth-status": "signed-out",
        "x-robots-tag": "noindex, nofollow",
      },
    });

    const normalized = normalizeMiddlewareResponse(req, clerkRes);
    expect(normalized.headers.get("x-middleware-rewrite")).toBeNull();
    expect(normalized.headers.get("x-middleware-next")).toBe("1");
    expect(normalized.headers.get("x-middleware-request-x-clerk-auth-status")).toBe("signed-out");
    expect(normalized.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("preserves genuine rewrites to different pathnames", () => {
    const req = new NextRequest("http://localhost:3000/protected");
    const clerkRes = new Response(null, {
      status: 200,
      headers: { "x-middleware-rewrite": "http://localhost:3000/clerk_12345" },
    });

    const normalized = normalizeMiddlewareResponse(req, clerkRes);
    expect(normalized.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/clerk_12345");
    expect(normalized.headers.get("x-middleware-next")).toBeNull();
  });

  it("rewrites disabled /puzzles and /tournaments requests to /feature-paused without losing noindex", async () => {
    const puzzlesReq = new NextRequest("http://127.0.0.1:3167/puzzles", {
      headers: { host: "127.0.0.1:3167" },
    });
    const tournamentsReq = new NextRequest("http://127.0.0.1:3167/tournaments/abc", {
      headers: { host: "127.0.0.1:3167" },
    });

    const pRes = await proxy(puzzlesReq, {} as never);
    const tRes = await proxy(tournamentsReq, {} as never);

    expect(pRes?.headers.get("x-middleware-rewrite")).toBe(
      "http://127.0.0.1:3167/feature-paused?feature=puzzles",
    );
    expect(pRes?.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(tRes?.headers.get("x-middleware-rewrite")).toBe(
      "http://127.0.0.1:3167/feature-paused?feature=tournaments",
    );
    expect(tRes?.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("does not redirect www.abaychess.com back to apex (avoiding loop with Vercel Domains)", async () => {
    const req = new NextRequest("https://www.abaychess.com/", {
      headers: { host: "www.abaychess.com" },
    });
    const res = await proxy(req, {} as never);
    expect(res?.status).toBe(200);
    expect(res?.headers.get("location")).toBeNull();
    expect(res?.headers.get("x-middleware-next")).toBe("1");
  });
});
