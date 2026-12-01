"use client";
// src/components/tutor/access.tsx
// Who may use the tutor. The real app answers from Clerk's session claims
// (`has({ feature: "tutor" })`, docs/PRO_TUTOR.md §2); the dev harness answers from
// a scenario. Server-side gating lives in the tutor route, never here — this only
// decides which panel state to draw.
import { useAuth } from "@clerk/nextjs";
import { createContext, useContext } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { TUTOR_FEATURE } from "@/lib/constants";
import { useNow } from "@/lib/ui";

/**
 * Where the locked panel leaves the game id before it sends the member to `/pro`
 * (docs/PRO_TUTOR.md §2), so the welcome state on that page can offer "Back to the
 * game". `sessionStorage`, not a query string: the id is not something to publish in
 * a URL that a member might paste, and checkout bounces through Clerk's own pages.
 *
 * One key, defined once, because two packages read it: the tutor panel writes it and
 * `src/components/pro` reads it.
 */
export const TUTOR_RETURN_KEY = "castle:tutor:return";

/** Every accessor is guarded: Safari's private mode throws on `sessionStorage`. */
export function rememberTutorReturn(gameId: string): void {
  try {
    sessionStorage.setItem(TUTOR_RETURN_KEY, gameId);
  } catch {
    /* no session storage — the welcome state simply offers no return link. */
  }
}

export function readTutorReturn(): string | null {
  try {
    return sessionStorage.getItem(TUTOR_RETURN_KEY);
  } catch {
    return null;
  }
}

export function clearTutorReturn(): void {
  try {
    sessionStorage.removeItem(TUTOR_RETURN_KEY);
  } catch {
    /* nothing to clear. */
  }
}

export interface TutorAccess {
  /** true = Pro member with the tutor feature; false = not; undefined = not known yet. */
  hasTutor: boolean | undefined;
}

const TutorAccessContext = createContext<TutorAccess | null>(null);

/** Wrap a subtree to force an answer (the dev harness, stories, tests). */
export function TutorAccessProvider({
  value,
  children,
}: {
  value: TutorAccess;
  children: React.ReactNode;
}) {
  return <TutorAccessContext.Provider value={value}>{children}</TutorAccessContext.Provider>;
}

export function useTutorAccess(): TutorAccess {
  const forced = useContext(TutorAccessContext);
  const { isLoaded, isSignedIn, has } = useAuth();
  const shouldQuery = forced === null && isLoaded && isSignedIn;
  const me = useQuery(api.players.me, shouldQuery ? {} : "skip");
  const isAdmin = useQuery(api.admin.isAdmin, shouldQuery ? {} : "skip");
  const now = useNow(60_000);

  if (forced !== null) return forced;
  if (!isLoaded) return { hasTutor: undefined };
  if (!isSignedIn) return { hasTutor: false };

  const checkHas = has as
    | ((params: { feature?: string; plan?: string }) => boolean)
    | undefined;
  const hasAccess =
    Boolean(isAdmin === true) ||
    Boolean(checkHas?.({ feature: TUTOR_FEATURE })) ||
    Boolean(checkHas?.({ plan: "pro" })) ||
    Boolean(checkHas?.({ plan: "cplan_3J91JCm7kGNI2K1eTg64Iugeoad" })) ||
    Boolean(me?.proUntil && me.proUntil > now);
  return { hasTutor: hasAccess };
}
