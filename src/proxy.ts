// src/proxy.ts — Clerk route protection (separated Player, Admin, Owner portals)
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { isFeatureEnabled, type FeatureFlagKey } from "@/lib/feature-flags";

const isAdminSignInRoute = createRouteMatcher(["/admin/sign-in(.*)"]);
const isOwnerSignInRoute = createRouteMatcher(["/owner/sign-in(.*)"]);
const isPlayerAuthRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/complete-profile(.*)",
]);
const isAdminRoute = createRouteMatcher(["/admin(.*)"]);
const isOwnerRoute = createRouteMatcher(["/owner(.*)"]);
const isPuzzlesRoute = createRouteMatcher(["/puzzles(.*)"]);
const isTournamentsRoute = createRouteMatcher(["/tournaments(.*)"]);

const isProtectedPlayerRoute = createRouteMatcher([
  "/play(.*)",
  "/game(.*)",
  "/history(.*)",
  "/settings(.*)",
  "/profile(.*)",
  "/wallet(.*)",
  "/puzzles(.*)",
  "/tournaments(.*)",
  "/feedback(.*)",
  "/complete-profile(.*)",
  "/players(.*)",
  "/friends(.*)",
  "/notifications(.*)",
]);

function withNoIndexHeader(response: NextResponse): NextResponse {
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

function getDisabledFeature(req: NextRequest): FeatureFlagKey | null {
  if (isPuzzlesRoute(req) && !isFeatureEnabled("puzzles")) {
    return "puzzles";
  }
  if (isTournamentsRoute(req) && !isFeatureEnabled("tournaments")) {
    return "tournaments";
  }
  return null;
}

/**
 * Normalizes `@clerk/nextjs` self-rewrites back into `x-middleware-next: 1`.
 *
 * `@clerk/nextjs`'s `decorateRequest()` replaces `x-middleware-next: 1` with
 * `x-middleware-rewrite: <req.url>`. In `next start`, Next's Node middleware runner
 * constructs `req.url` with `fetchHostname || "localhost"`, whereas `resolve-routes`
 * compares rewrites against `initUrl` (e.g. `127.0.0.1` with `-H 127.0.0.1`, `[::1]`,
 * or reverse-proxy hosts). Any origin mismatch turns the rewrite into an external
 * HTTP `proxyRequest` back to the server itself, looping infinitely until timeout.
 */
export function normalizeMiddlewareResponse(req: NextRequest, response: Response): Response {
  const rewriteHeader = response.headers.get("x-middleware-rewrite");
  if (!rewriteHeader) {
    return response;
  }
  try {
    const rewriteUrl = new URL(rewriteHeader, req.nextUrl);
    if (
      rewriteUrl.pathname === req.nextUrl.pathname &&
      rewriteUrl.search === req.nextUrl.search
    ) {
      const normalizedHeaders = new Headers(response.headers);
      normalizedHeaders.delete("x-middleware-rewrite");
      normalizedHeaders.set("x-middleware-next", "1");
      return new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: normalizedHeaders,
      });
    }
  } catch {
    // Let Next handle non-URL rewrite targets unchanged.
  }
  return response;
}

const clerkProxy = clerkMiddleware(async (auth, req) => {
  if (isAdminSignInRoute(req) || isOwnerSignInRoute(req)) {
    return withNoIndexHeader(NextResponse.next());
  }

  // Disabled feature routes render their temporary-unavailability view without auth/data blocking,
  // but must never be indexed by search engines.
  if (getDisabledFeature(req)) {
    return withNoIndexHeader(NextResponse.next());
  }

  if (isAdminRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/admin/sign-in", req.url));
    }
    return withNoIndexHeader(NextResponse.next());
  }

  if (isOwnerRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/owner/sign-in", req.url));
    }
    return withNoIndexHeader(NextResponse.next());
  }

  if (isProtectedPlayerRoute(req)) {
    await auth.protect();
    return withNoIndexHeader(NextResponse.next());
  }

  if (isPlayerAuthRoute(req)) {
    return withNoIndexHeader(NextResponse.next());
  }
});

export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const disabledFeature = getDisabledFeature(req);
  if (disabledFeature) {
    const proto =
      req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      req.nextUrl.protocol.replace(":", "") ||
      "http";
    const host =
      req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      req.headers.get("host");
    const baseUrl = host ? `${proto}://${host}` : req.nextUrl.origin;
    const rewriteUrl = new URL("/feature-paused", baseUrl);
    rewriteUrl.searchParams.set("feature", disabledFeature);
    return withNoIndexHeader(NextResponse.rewrite(rewriteUrl));
  }
  if (req.nextUrl.pathname === "/feature-paused") {
    return withNoIndexHeader(NextResponse.next());
  }
  const response = await clerkProxy(req, event);
  if (response instanceof Response) {
    return normalizeMiddlewareResponse(req, response);
  }
  return response;
}

export default proxy;

export const config = {
  matcher: [
    "/((?!_next|robots\\.txt|sitemap\\.xml|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|wasm|hdr|glb)).*)",
    "/(api|trpc)(.*)",
  ],
};
