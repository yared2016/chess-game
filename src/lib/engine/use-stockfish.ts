// src/lib/engine/use-stockfish.ts
"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { toast } from "sonner";
import { useAiStore } from "@/lib/stores/ai-store";
import { useUiStore } from "@/lib/stores/ui-store";
import type { EngineBuild } from "@/lib/constants";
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

const SF18_FALLBACK_STORAGE_KEY = "abaychess:sf18-fallback-v1";
const SF18_FALLBACK_TTL_MS = 24 * 60 * 60 * 1000;

function readPersistedSf18Fallback(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(SF18_FALLBACK_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { ts?: unknown };
    if (typeof parsed.ts === "number" && Date.now() - parsed.ts < SF18_FALLBACK_TTL_MS) {
      return true;
    }
    window.localStorage.removeItem(SF18_FALLBACK_STORAGE_KEY);
  } catch {
    // Private browsing or blocked storage
  }
  return false;
}

function markSf18Failed(): void {
  sf18Failed = true;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SF18_FALLBACK_STORAGE_KEY, JSON.stringify({ ts: Date.now() }));
  } catch {
    // Ignore storage quota / security errors
  }
}

/** Remembers whether sf18 failed in this browser so future games/reloads boot sf11 directly. */
let sf18Failed = false;
const inflightSwaps = new WeakMap<StockfishEngine, Promise<StockfishEngine>>();

export function acquirePreferredEngine(): StockfishEngine {
  if (!sf18Failed && readPersistedSf18Fallback()) {
    sf18Failed = true;
  }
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
      markSf18Failed();
      const next = swapSharedEngine("sf11");
      void next.init().catch(() => undefined);
      return;
    }
    if (shared !== null && shared.build === "sf11") {
      markSf18Failed();
      void shared.init().catch(() => undefined);
      return;
    }
    throw err;
  });
}

function swapToSf11(failedEngine: StockfishEngine): Promise<StockfishEngine> {
  const existing = inflightSwaps.get(failedEngine);
  if (existing) return existing;

  markSf18Failed();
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
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SF18_FALLBACK_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function clearInMemoryEngineFallbackForTest(): void {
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

    const publishFor = (build: EngineBuild) => (status: EngineStatus) => {
      // Suppress transient "error" while sf18 hands off automatically to sf11; only
      // surface "error" if the compatibility engine (sf11) itself cannot run.
      if (status === "error" && build === "sf18") {
        useAiStore.getState().setEngineStatus("loading");
        return;
      }
      useAiStore.getState().setEngineStatus(status);
    };
    const publishProgress = (progress: EngineProgress) => {
      useAiStore.getState().setDownloadPercent(progress.percent);
    };

    let detach: (() => void) | null = null;
    const attach = (engine: StockfishEngine) => {
      engineRef.current = engine;
      const publish = publishFor(engine.build);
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
