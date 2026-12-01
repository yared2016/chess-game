"use client";
// src/components/landing/hero-board.tsx  [U1]
// The signature of the whole redesign (§1.4): the Opera Game replaying on a real
// 3D board in the room the visitor is pointing at. One Canvas on the page, and it
// is this one.
//
// Three states, in order of preference:
//   * WebGL2 available   → Board3D in showcase mode (§10.4), faded in over 800ms
//     once it reports its first frame (§1.3).
//   * WebGL2 unavailable → the 2D MiniBoard at hero size, driven by the SAME
//     replay, so the section never blanks (§3).
//   * client not ready   → a quiet placeholder of exactly the same size; the canvas
//     must not mount during SSR or the hydrating render, and nothing may shift.
import { useCallback, useEffect, useState } from "react";
import { Board3DLoader } from "@/components/board3d/board-3d-loader";
import type { Board3DShowcase } from "@/components/board3d/showcase";
import { MiniBoard } from "@/components/ui-kit";
import { useUiStore } from "@/lib/stores/ui-store";
import { cn, useReducedMotion } from "@/lib/ui";
import { probeWebgl } from "@/lib/webgl";
import type {
  BoardViewProps,
  ResolvedQualityTier,
  RoomPresetId,
} from "@/lib/types";
import type { ShowcaseGame } from "./use-showcase-game";

const NOOP = () => {};

export interface HeroBoardProps {
  game: ShowcaseGame;
  room: RoomPresetId;
  /** "low" on phones, "medium" everywhere else (§3). */
  tier: ResolvedQualityTier;
  className?: string;
  isMobile?: boolean;
}

export function HeroBoard(props: HeroBoardProps) {
  const { game, room, tier, className, isMobile = false } = props;
  const reducedMotion = useReducedMotion();
  const webglAvailable = useUiStore((state) => state.webglAvailable);
  const [failed, setFailed] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const [upgradeReady, setUpgradeReady] = useState(false);

  // Defer WebGL probing & 3D bundle mount until initial hydration and input responsiveness settle,
  // preventing heavy Three.js/shader startup from blocking homepage navigation and controls.
  useEffect(() => {
    if (isMobile) return;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;

    const triggerUpgrade = () => {
      if (useUiStore.getState().webglAvailable === null) {
        useUiStore.getState().setWebglAvailable(probeWebgl().ok);
      }
      setUpgradeReady(true);
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleId = window.requestIdleCallback(triggerUpgrade, { timeout: 2200 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timer = globalThis.setTimeout(triggerUpgrade, 1800);
    return () => globalThis.clearTimeout(timer);
  }, [isMobile]);

  const onRenderFailure = useCallback(() => {
    // Quietly: the visitor did not ask for a 3D board, so they are not told that the
    // one they got is the second choice. The position keeps playing either way.
    setFailed(true);
  }, []);

  const onFirstFrame = useCallback(() => setFirstFrame(true), []);

  const board: BoardViewProps = {
    fen: game.fen,
    position: game.position,
    orientation: "w",
    turn: game.turn,
    interactive: false,
    animate: !reducedMotion,
    selectedSquare: null,
    legalTargets: [],
    lastMove: game.lastMove,
    checkSquare: game.checkSquare,
    captured: game.captured,
    promotion: null,
    reviewPly: null,
    onSquareSelect: NOOP,
    onMove: NOOP,
    onPromotionChoice: NOOP,
    onDeselect: NOOP,
    onRenderFailure,
  };

  const showcase: Board3DShowcase = {
    roomPreset: room,
    cameraPreset: "cinematic",
    tier,
    postFx: false,
    hideControls: true,
    pauseWhenOffscreen: true,
    maxDpr: 1.5,
  };

  const show3D = !isMobile && upgradeReady && webglAvailable === true && !failed;
  const showFallback = isMobile || !upgradeReady || webglAvailable !== true || failed;

  return (
    <div className={cn("relative h-full w-full", className)}>
      {/* The one gradient the system allows (§1.1). */}
      <div aria-hidden className="hero-vignette pointer-events-none absolute inset-0" />

      {/* Instant 2D board: renders from millisecond 0 while the 3D scene,
          Three.js bundle, and room textures download in the background. Once the
          3D first frame is ready, it smoothly fades in on top. */}
      {!firstFrame || showFallback ? (
        <div className="hero-canvas-blend absolute inset-0 grid place-items-center p-2">
          <MiniBoard
            fen={game.fen}
            lastMove={game.lastMove}
            size={640}
            label="The Opera Game, replaying move by move"
            className="h-full max-h-full w-auto max-w-full rounded-xl shadow-soft"
          />
        </div>
      ) : null}

      {show3D ? (
        <div
          className="hero-canvas-blend absolute inset-0 transition-opacity ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            opacity: firstFrame ? 1 : 0,
            transitionDuration: reducedMotion ? "0ms" : "var(--dur-canvas)",
          }}
        >
          <Board3DLoader {...board} showcase={showcase} onFirstFrame={onFirstFrame} />
        </div>
      ) : null}
    </div>
  );
}
