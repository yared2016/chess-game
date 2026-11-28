// src/components/providers/player-sync.tsx
"use client";

import { usePathname } from "next/navigation";
import { usePlayerSync } from "@/hooks/use-player-sync";

function ActivePlayerSync() {
  usePlayerSync();
  return null;
}

/**
 * Only runs player session sync outside standalone Admin & Owner portals.
 */
export function PlayerSync() {
  const pathname = usePathname();
  if (
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/owner")
  ) {
    return null;
  }
  return <ActivePlayerSync />;
}
