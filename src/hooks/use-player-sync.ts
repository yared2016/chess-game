// src/hooks/use-player-sync.ts
"use client";

import { useEffect, useRef } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useUiStore } from "@/lib/stores/ui-store";

/**
 * Provisions a `players` document ONLY for player / unregistered accounts.
 * Admin and Owner accounts never create or sync player records.
 */
export function usePlayerSync(): void {
  const { isAuthenticated } = useConvexAuth();
  const session = useQuery(api.staff.getPortalSession, isAuthenticated ? {} : "skip");
  const ensurePlayer = useMutation(api.players.ensurePlayer);
  const ensureStarted = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      ensureStarted.current = false;
      return;
    }
    if (!session) return;
    if (session.role === "owner" || session.role === "staff_admin") return;
    if (ensureStarted.current) return;

    ensureStarted.current = true;
    ensurePlayer({}).catch((error: unknown) => {
      ensureStarted.current = false;
      console.error("[player-sync] ensurePlayer failed", error);
    });
  }, [isAuthenticated, session, ensurePlayer]);

  const settings = useQuery(
    api.players.me,
    isAuthenticated && session?.role === "player" ? {} : "skip",
  );

  useEffect(() => {
    if (!settings) return;
    useUiStore.getState().hydrateFromServer({
      boardView: settings.boardView,
      roomPreset: settings.roomPreset,
      roomColors: settings.roomColors ?? null,
      boardFlipEnabled: settings.boardFlipEnabled,
      qualityTier: settings.qualityTier,
      postFxEnabled: settings.postFxEnabled,
    });
  }, [settings]);
}
