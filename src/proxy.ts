// src/proxy.ts — Clerk route protection (separated Player, Admin, Owner portals)
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isAdminSignInRoute = createRouteMatcher(["/admin/sign-in(.*)"]);
const isOwnerSignInRoute = createRouteMatcher(["/owner/sign-in(.*)"]);
const isAdminRoute = createRouteMatcher(["/admin(.*)"]);
const isOwnerRoute = createRouteMatcher(["/owner(.*)"]);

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

export default clerkMiddleware(async (auth, req) => {
  if (isAdminSignInRoute(req) || isOwnerSignInRoute(req)) {
    return NextResponse.next();
  }

  if (isAdminRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/admin/sign-in", req.url));
    }
    return NextResponse.next();
  }

  if (isOwnerRoute(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.redirect(new URL("/owner/sign-in", req.url));
    }
    return NextResponse.next();
  }

  if (isProtectedPlayerRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|wasm|hdr|glb)).*)",
    "/(api|trpc)(.*)",
  ],
};
