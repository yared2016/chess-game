// src/hooks/use-fair-play-telemetry.ts
"use client";

import { useEffect, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

interface TelemetryOptions {
  gameId: Id<"games">;
  isMyTurn: boolean;
  isOnlineGame: boolean;
  isGameOver: boolean;
  moveCount: number;
}

export function useFairPlayTelemetry({
  gameId,
  isMyTurn,
  isOnlineGame,
  isGameOver,
  moveCount,
}: TelemetryOptions) {
  const recordTelemetry = useMutation(api.fairPlay.recordGameTelemetry);

  const blurCountRef = useRef<number>(0);
  const lastBlurAtRef = useRef<number>(0);
  const turnStartTimeRef = useRef<number | null>(null);
  const moveTimesRef = useRef<number[]>([]);
  const prevMoveCountRef = useRef<number>(moveCount);
  const reportedRef = useRef<boolean>(false);

  // Reset telemetry state cleanly whenever switching to a new game / rematch
  useEffect(() => {
    blurCountRef.current = 0;
    lastBlurAtRef.current = 0;
    turnStartTimeRef.current = null;
    moveTimesRef.current = [];
    prevMoveCountRef.current = moveCount;
    reportedRef.current = false;
  }, [gameId]);

  // Track turn start timestamp and move durations
  useEffect(() => {
    if (!isOnlineGame) return;

    if (isMyTurn) {
      turnStartTimeRef.current = Date.now();
    } else if (turnStartTimeRef.current !== null && moveCount > prevMoveCountRef.current) {
      const durationMs = Date.now() - turnStartTimeRef.current;
      moveTimesRef.current.push(durationMs);
      turnStartTimeRef.current = null;
    }
    prevMoveCountRef.current = moveCount;
  }, [isMyTurn, isOnlineGame, moveCount]);

  // Track window/tab blur specifically while it is the player's turn (deduped across blur + visibilitychange)
  useEffect(() => {
    if (!isOnlineGame) return;

    const recordBlur = () => {
      if (!isMyTurn || isGameOver) return;
      const now = Date.now();
      if (now - lastBlurAtRef.current < 500) return;
      lastBlurAtRef.current = now;
      blurCountRef.current += 1;
    };

    const handleBlur = () => {
      recordBlur();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        recordBlur();
      }
    };

    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isMyTurn, isOnlineGame, isGameOver]);

  // Report telemetry once on game completion
  useEffect(() => {
    if (!isOnlineGame || !isGameOver || reportedRef.current) return;

    const times = moveTimesRef.current;
    const totalMoves = times.length;

    const avgMoveTimeMs =
      times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 3000;

    const variance =
      times.length > 1
        ? Math.sqrt(
            times.map((x) => Math.pow(x - avgMoveTimeMs, 2)).reduce((a, b) => a + b, 0) /
              times.length,
          )
        : 2000;

    const tabBlurCount = blurCountRef.current;
    const blursPerMove = totalMoves > 0 ? tabBlurCount / totalMoves : 0;

    reportedRef.current = true;

    recordTelemetry({
      gameId,
      tabBlurCount,
      blursPerMove,
      avgMoveTimeMs,
      moveTimeVariance: variance,
      totalMoves: Math.max(1, totalMoves),
    }).catch(() => {
      // Silent telemetry catch
    });
  }, [isOnlineGame, isGameOver, gameId, recordTelemetry]);
}
