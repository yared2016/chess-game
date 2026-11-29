// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENGINE_INIT_TIMEOUT_MS,
  StockfishEngine,
  disposeSharedEngine,
} from "../stockfish-client";
import {
  acquirePreferredEngine,
  bootEngineWithFallback,
  clearInMemoryEngineFallbackForTest,
  getEngineFallbackStateForTest,
  resetEngineSessionForTest,
  retryEngineInstance,
  searchWithFailover,
} from "../use-stockfish";

type WorkerHandler = ((ev: { data: unknown }) => void) | null;
type ErrorHandler = (() => void) | null;

class ControlledWorker {
  static instances: ControlledWorker[] = [];
  static constructError: Error | null = null;
  static modeByUrl: Record<string, "ok" | "fail-init" | "hang-init" | "fail-after-uciok"> = {};

  onmessage: WorkerHandler = null;
  onerror: ErrorHandler = null;
  onmessageerror: ErrorHandler = null;
  terminated = false;
  posted: unknown[] = [];
  progressPort: MessagePort | null = null;

  constructor(public readonly url: string) {
    if (ControlledWorker.constructError) {
      throw ControlledWorker.constructError;
    }
    ControlledWorker.instances.push(this);
  }

  postMessage(data: unknown): void {
    this.posted.push(data);
    if (typeof data === "object" && data !== null && "progressPort" in data) {
      this.progressPort = (data as { progressPort: MessagePort }).progressPort;
      return;
    }
    if (typeof data !== "string") return;
    const mode = ControlledWorker.modeByUrl[this.url] ?? "ok";

    queueMicrotask(() => {
      if (this.terminated) return;
      if (data === "uci") {
        if (mode === "fail-init") {
          this.onerror?.();
          return;
        }
        if (mode === "hang-init") {
          return;
        }
        this.emit("uciok");
      } else if (data === "isready") {
        if (mode === "fail-after-uciok") {
          this.onerror?.();
          return;
        }
        this.emit("readyok");
      } else if (data.startsWith("go ")) {
        this.emit("info depth 6 multipv 1 score cp 25 pv d7d5");
        this.emit("bestmove d7d5 ponder d2d4");
      }
    });
  }

  emit(line: string): void {
    this.onmessage?.({ data: line });
  }

  crash(): void {
    this.onerror?.();
  }

  terminate(): void {
    this.terminated = true;
  }
}

describe("StockfishEngine crash & retry recovery", () => {
  const originalWorker = globalThis.Worker;
  const originalWebAssembly = globalThis.WebAssembly;

  beforeEach(() => {
    ControlledWorker.instances = [];
    ControlledWorker.constructError = null;
    ControlledWorker.modeByUrl = {};
    vi.stubGlobal("Worker", ControlledWorker);
    vi.stubGlobal("WebAssembly", {
      validate: () => true,
    });
    disposeSharedEngine();
    resetEngineSessionForTest();
  });

  afterEach(() => {
    disposeSharedEngine();
    resetEngineSessionForTest();
    globalThis.Worker = originalWorker;
    globalThis.WebAssembly = originalWebAssembly;
    vi.unstubAllGlobals();
  });

  it("sets status=error and allows retry when new Worker() throws synchronously", async () => {
    const engine = new StockfishEngine("sf18");
    ControlledWorker.constructError = new Error("worker-blocked");

    await expect(engine.init()).rejects.toThrow("worker-blocked");
    expect(engine.getStatus()).toBe("error");

    // Subsequent retry must actually construct a fresh worker instead of returning cached rejection.
    ControlledWorker.constructError = null;
    await expect(engine.init()).resolves.toBeUndefined();
    expect(engine.getStatus()).toBe("ready");
    expect(ControlledWorker.instances).toHaveLength(1);
  });

  it("clears readyPromise and tears down dead worker if worker.onerror fires AFTER init()", async () => {
    const engine = new StockfishEngine("sf18");
    await engine.init();
    expect(engine.getStatus()).toBe("ready");
    const firstWorker = ControlledWorker.instances[0];

    // Simulate post-init WASM OOM / runtime worker crash.
    firstWorker.crash();
    expect(engine.getStatus()).toBe("error");
    expect(firstWorker.terminated).toBe(true);

    // Retry must spawn a brand-new worker and transition back to ready.
    await expect(engine.init()).resolves.toBeUndefined();
    expect(engine.getStatus()).toBe("ready");
    expect(ControlledWorker.instances).toHaveLength(2);
  });

  it("remembers sf18 failure across game sessions and boots sf11 directly on the next game", async () => {
    ControlledWorker.modeByUrl["/stockfish/sf18/stockfish-18-lite-single.js"] = "fail-init";

    const firstEngine = acquirePreferredEngine();
    expect(firstEngine.build).toBe("sf18");

    bootEngineWithFallback(firstEngine);
    await vi.waitFor(() => {
      expect(getEngineFallbackStateForTest().sf18Failed).toBe(true);
    });

    // Simulate user leaving game 1 -> shared refCount drops to 0.
    disposeSharedEngine();

    // Starting game 2 must acquire sf11 directly (never re-trying dead sf18 and getting stuck in error).
    const secondEngine = acquirePreferredEngine();
    expect(secondEngine.build).toBe("sf11");
    await expect(secondEngine.init()).resolves.toBeUndefined();
    expect(secondEngine.getStatus()).toBe("ready");
  });

  it("fails over an in-flight search() from broken sf18 to recovered sf11", async () => {
    ControlledWorker.modeByUrl["/stockfish/sf18/stockfish-18-lite-single.js"] = "fail-after-uciok";

    const engine = acquirePreferredEngine();
    bootEngineWithFallback(engine);

    let current: StockfishEngine | null = engine;
    const res = await searchWithFailover(
      () => current,
      (next) => {
        current = next;
      },
      {
        fen: "rnbqkbnr/pppppppp/8/8/5P2/8/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
        depth: 6,
        multiPv: 1,
        skillLevel: 5,
        timeoutMs: 2000,
      },
    );

    expect(res.bestmove).toBe("d7d5");
    expect(current?.build).toBe("sf11");
  });

  it("recovers via retryEngineInstance after sf11 fails then succeeds", async () => {
    ControlledWorker.modeByUrl["/stockfish/sf18/stockfish-18-lite-single.js"] = "fail-init";
    ControlledWorker.modeByUrl["/stockfish/sf11/stockfish.js"] = "fail-init";

    const sf18 = acquirePreferredEngine();
    bootEngineWithFallback(sf18);

    await vi.waitFor(() => {
      const state = getEngineFallbackStateForTest();
      expect(state.sf18Failed).toBe(true);
    });

    // Give sf11 time to fail too.
    await new Promise((r) => setTimeout(r, 20));
    expect(acquirePreferredEngine().getStatus()).toBe("error");

    // Now network/worker recovers and user clicks Retry.
    ControlledWorker.modeByUrl["/stockfish/sf11/stockfish.js"] = "ok";
    let current = acquirePreferredEngine();
    retryEngineInstance(current, (next) => {
      current = next;
    });

    await vi.waitFor(() => {
      expect(current.getStatus()).toBe("ready");
    });
  });

  it("fails over from slow-downloading sf18 to sf11 within 15s instead of hanging 2 minutes", async () => {
    vi.useFakeTimers();
    try {
      ControlledWorker.modeByUrl["/stockfish/sf18/stockfish-18-lite-single.js"] = "hang-init";
      ControlledWorker.modeByUrl["/stockfish/sf11/stockfish.js"] = "ok";

      const sf18 = acquirePreferredEngine();
      const bootPromise = bootEngineWithFallback(sf18);

      await vi.advanceTimersByTimeAsync(ENGINE_INIT_TIMEOUT_MS + 10);
      await bootPromise;

      const current = acquirePreferredEngine();
      expect(current.build).toBe("sf11");
      expect(current.getStatus()).toBe("ready");
      expect(getEngineFallbackStateForTest().sf18Failed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("bails out of slow sf18 at 5s when progress is under 25% and persists across reloads", async () => {
    vi.useFakeTimers();
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });
    try {
      ControlledWorker.modeByUrl["/stockfish/sf18/stockfish-18-lite-single.js"] = "hang-init";
      ControlledWorker.modeByUrl["/stockfish/sf11/stockfish.js"] = "ok";

      const sf18 = acquirePreferredEngine();
      const bootPromise = bootEngineWithFallback(sf18);
      await vi.advanceTimersByTimeAsync(5_100);

      const sf18Worker = ControlledWorker.instances[0];
      expect(sf18Worker?.progressPort).not.toBeNull();
      sf18Worker!.progressPort!.postMessage({
        percent: 0.05,
        loaded: 360_000,
        total: 7_295_411,
      });

      await vi.advanceTimersByTimeAsync(20);
      await bootPromise;

      expect(acquirePreferredEngine().build).toBe("sf11");
      expect(store.size).toBe(1);

      // Simulate a fresh page reload (clears RAM flag + shared engine, keeps localStorage)
      disposeSharedEngine();
      clearInMemoryEngineFallbackForTest();
      const afterReload = acquirePreferredEngine();
      expect(afterReload.build).toBe("sf11");
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
