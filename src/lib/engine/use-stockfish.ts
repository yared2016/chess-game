// src/lib/engine/use-stockfish.ts
"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { toast } from "sonner";
import { useAiStore } from "@/lib/stores/ai-store";
import { useUiStore } from "@/lib/stores/ui-store";
import type { EngineStatus } from "@/lib/types";
import {
  acquireEngine,
  EngineUnavailableError,
  onSharedEngineChange,
  peekSharedEngine,
  releaseEngine,
  swapSharedEngine,
  type EngineProgress,
  type SearchRequest,
  type SearchResult,
  type StockfishEngine,
} from "./stockfish-client";

let fallbackToastShown = false;

/** Remembers whether sf18 failed in this browser tab so future games boot sf11 directly. */
let sf18Failed = false;
const inflightSwaps = new WeakMap<StockfishEngine, Promise<StockfishEngine>>();

export function acquirePreferredEngine(): StockfishEngine {
  return acquireEngine(sf18Failed ? "sf11" : undefined);
}

/**
 * Warms the engine worker and swaps a broken sf18 build to sf11 automatically.
 */
export function bootEngineWithFallback(engine: StockfishEngine): Promise<void> {
  return engine.init().catch((err) => {
    if (engine.build !== "sf18") {
      throw err;
    }
    const shared = peekSharedEngine();
    // If sf18 is still the active shared engine (not unmounted cleanly via releaseEngine),
    // or if sf18Failed was triggered for this engine, switch the shared singleton to sf11.
    if (shared === engine) {
      sf18Failed = true;
      const next = swapSharedEngine("sf11");
      void next.init().catch(() => undefined);
      return;
    }
    if (shared !== null && shared.build === "sf11") {
      sf18Failed = true;
      void shared.init().catch(() => undefined);
      return;
    }
    throw err;
  });
}

function swapToSf11(failedEngine: StockfishEngine): Promise<StockfishEngine> {
  const existing = inflightSwaps.get(failedEngine);
  if (existing) return existing;

  sf18Failed = true;
  const task = (async () => {
    const shared = peekSharedEngine();
    if (shared === failedEngine || shared === null || shared.build === "sf18") {
      return swapSharedEngine("sf11");
    }
    return shared;
  })();
  inflightSwaps.set(failedEngine, task);
  return task;
}

/**
 * Runs a search and fails over cleanly from sf18 -> sf11 if sf18 dies before/during search.
 */
export async function searchWithFailover(
  getEngine: () => StockfishEngine | null,
  setEngine: (next: StockfishEngine) => void,
  request: SearchRequest,
): Promise<SearchResult> {
  const engine = getEngine();
  if (engine === null) {
    throw new EngineUnavailableError("engine-unavailable");
  }
  try {
    return await engine.search(request);
  } catch (err) {
    if (request.signal?.aborted) throw err;
    const shared = peekSharedEngine();
    const swappedAlready = shared !== null && shared.build === "sf11";
    const stillActiveFailure = !engine.isDisposed();
    if (engine.build === "sf18" && (swappedAlready || stillActiveFailure)) {
      const next = swappedAlready ? shared : await swapToSf11(engine);
      setEngine(next);
      await bootEngineWithFallback(next);
      return await next.search(request);
    }
    throw err;
  }
}

export function retryEngineInstance(
  engine: StockfishEngine | null,
  onSwap?: (next: StockfishEngine) => void,
): void {
  if (engine === null) return;
  if (engine.build === "sf18" && sf18Failed) {
    void swapToSf11(engine).then((next) => {
      onSwap?.(next);
      void bootEngineWithFallback(next).catch(() => undefined);
    });
    return;
  }
  void bootEngineWithFallback(engine).catch(() => undefined);
}

export function resetEngineSessionForTest(): void {
  fallbackToastShown = false;
  sf18Failed = false;
}

export function getEngineFallbackStateForTest(): { sf18Failed: boolean; fallbackToastShown: boolean } {
  return { sf18Failed, fallbackToastShown };
}

function showFallbackToast(): void {
  if (fallbackToastShown) return;
  fallbackToastShown = true;
  toast.info("Using compatibility chess engine (SF11)", {
    description: sf18Failed
      ? "The primary NNUE engine could not start in this browser; playing with SF11 instead."
      : "This browser does not support WASM SIMD; playing with SF11 instead.",
  });
}

export interface UseStockfish {
  search(request: SearchRequest): Promise<SearchResult>;
  newGame(): Promise<void>;
  stop(): void;
  retry(): void;
  engineRef: RefObject<StockfishEngine | null>;
}

/**
 * Shared Stockfish React hook wired to `useAiStore` & `useUiStore`.
 * Handles initial download, SF18 -> SF11 automatic fallback, retry, and cleanup.
 */
export function useStockfish(enabled: boolean): UseStockfish {
  const engineRef = useRef<StockfishEngine | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const publish = (status: EngineStatus) => {
      useAiStore.getState().setEngineStatus(status);
    };
    const publishProgress = (progress: EngineProgress) => {
      useAiStore.getState().setDownloadPercent(progress.percent);
    };

    let detach: (() => void) | null = null;
    const attach = (engine: StockfishEngine) => {
      engineRef.current = engine;
      const initialStatus = engine.getStatus();
      publish(engine.build === "sf11" && sf18Failed && initialStatus === "idle" ? "loading" : initialStatus);
      useUiStore.getState().setEngineBuild(engine.build);

      const lastProgress = engine.getProgress();
      if (lastProgress !== null) {
        publishProgress(lastProgress);
      } else {
        useAiStore.getState().setDownloadPercent(0);
      }

      const unsubStatus = engine.onStatus(publish);
      const unsubProgress = engine.onProgress(publishProgress);
      detach = () => {
        unsubStatus();
        unsubProgress();
      };

      if (engine.build === "sf11") showFallbackToast();

      void bootEngineWithFallback(engine).catch(() => undefined);
    };

    attach(acquirePreferredEngine());

    const unsubscribeSwap = onSharedEngineChange((next) => {
      detach?.();
      attach(next);
    });

    return () => {
      unsubscribeSwap();
      detach?.();
      engineRef.current = null;
      if (releaseEngine() === 0) {
        useAiStore.getState().setEngineStatus("idle");
        useAiStore.getState().setDownloadPercent(0);
      }
    };
  }, [enabled]);

  const search = useCallback((request: SearchRequest): Promise<SearchResult> => {
    return searchWithFailover(
      () => engineRef.current,
      (next) => {
        engineRef.current = next;
      },
      request,
    );
  }, []);

  const newGame = useCallback(async (): Promise<void> => {
    const engine = engineRef.current;
    if (engine === null) return;
    await engine.newGame().catch(async () => {
      const current = engineRef.current;
      if (current && current !== engine) {
        await current.newGame().catch(() => undefined);
      }
    });
  }, []);

  const stop = useCallback(() => {
    engineRef.current?.stop();
  }, []);

  const retry = useCallback(() => {
    retryEngineInstance(engineRef.current, (next) => {
      engineRef.current = next;
    });
  }, []);

  return { search, newGame, stop, retry, engineRef };
}
