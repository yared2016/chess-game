"use client";

import { useCallback, useMemo, useState } from "react";

export interface CursorPageMeta {
  page: number;
  totalPages: number;
  totalCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
  continueCursor: string | null;
}

export interface PaginationState {
  key: string;
  page: number;
  cursors: Array<string | null>;
}

export function createInitialPaginationState(filterKey = "default"): PaginationState {
  return {
    key: filterKey,
    page: 1,
    cursors: [null],
  };
}

export function resolvePaginationStateForKey(
  state: PaginationState,
  filterKey: string,
): PaginationState {
  return state.key === filterKey ? state : createInitialPaginationState(filterKey);
}

export function stepPaginationNext(
  state: PaginationState,
  filterKey: string,
  nextCursor: string | null,
): PaginationState {
  const base = resolvePaginationStateForKey(state, filterKey);
  const nextPage = base.page + 1;
  const nextCursors = [...base.cursors];
  nextCursors[nextPage - 1] = nextCursor;
  return {
    ...base,
    page: nextPage,
    cursors: nextCursors,
  };
}

export function stepPaginationPrevious(
  state: PaginationState,
  filterKey: string,
): PaginationState {
  const base = resolvePaginationStateForKey(state, filterKey);
  if (base.page <= 1) return base;
  return {
    ...base,
    page: base.page - 1,
  };
}

export function clampBoundPageMeta(
  currentPage: number,
  result?: CursorPageMeta | null,
) {
  const totalPages = Math.max(1, result?.totalPages ?? 1);
  const effectivePage = Math.min(Math.max(1, currentPage), totalPages);
  const hasPrevious = effectivePage > 1;
  const hasNext = Boolean(result?.hasNext) && effectivePage < totalPages;
  return {
    page: effectivePage,
    totalPages,
    totalCount: result?.totalCount ?? 0,
    hasPrevious,
    hasNext,
  };
}

/**
 * Shared client pagination state supporting both native Convex cursor stacks
 * and deterministic page numbers, automatically resetting to page 1 whenever
 * the serialized `filterKey` changes.
 */
export function useCursorPagination(filterKey = "default") {
  const [state, setState] = useState<PaginationState>(() =>
    createInitialPaginationState(filterKey),
  );

  // Synchronously derive page 1 when filters/search change without an extra effect render.
  const activeState = useMemo(
    () => resolvePaginationStateForKey(state, filterKey),
    [state, filterKey],
  );

  const currentCursor = activeState.cursors[activeState.page - 1] ?? null;

  const goToPrevious = useCallback(() => {
    setState((prev) => stepPaginationPrevious(prev, filterKey));
  }, [filterKey]);

  const goToNext = useCallback(
    (nextCursor: string | null) => {
      setState((prev) => stepPaginationNext(prev, filterKey, nextCursor));
    },
    [filterKey],
  );

  const goToPage = useCallback(
    (targetPage: number) => {
      const safePage = Math.max(1, Math.floor(targetPage));
      setState((prev) => {
        const base = resolvePaginationStateForKey(prev, filterKey);
        const nextCursors = [...base.cursors];
        while (nextCursors.length < safePage) {
          nextCursors.push(null);
        }
        return {
          ...base,
          page: safePage,
          cursors: nextCursors,
        };
      });
    },
    [filterKey],
  );

  const reset = useCallback(() => {
    setState(createInitialPaginationState(filterKey));
  }, [filterKey]);

  /**
   * Computes normalized boundary props from a paginated Convex response so
   * stale pages (e.g. if items are deleted live) clamp cleanly.
   */
  const bindResult = useCallback(
    (result?: CursorPageMeta | null) => {
      const bound = clampBoundPageMeta(activeState.page, result);
      return {
        ...bound,
        onPrevious: goToPrevious,
        onNext: () => {
          if (bound.hasNext) {
            goToNext(result?.continueCursor ?? null);
          }
        },
      };
    },
    [activeState.page, goToNext, goToPrevious],
  );

  return {
    page: activeState.page,
    cursor: currentCursor,
    goToPrevious,
    goToNext,
    goToPage,
    reset,
    bindResult,
  };
}
