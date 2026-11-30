// convex/lib/pagination.ts
// Shared server-side pagination constants, validators, and helpers (<= 10 items/page).
import { v, type GenericValidator } from "convex/values";

export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 10;
export const MAX_COUNT_SCAN = 2000;

export const vPaginationArgs = {
  cursor: v.optional(v.union(v.string(), v.null())),
  page: v.optional(v.number()),
  pageSize: v.optional(v.number()),
};

export function vPaginatedResponse<T extends GenericValidator>(itemValidator: T) {
  return v.object({
    items: v.array(itemValidator),
    page: v.number(),
    pageSize: v.number(),
    totalCount: v.number(),
    totalPages: v.number(),
    hasPrevious: v.boolean(),
    hasNext: v.boolean(),
    continueCursor: v.union(v.string(), v.null()),
    isDone: v.boolean(),
  });
}

export function clampPageSize(raw?: number | null): number {
  if (raw === undefined || raw === null || !Number.isFinite(raw)) {
    return DEFAULT_PAGE_SIZE;
  }
  return Math.max(1, Math.min(Math.floor(raw), MAX_PAGE_SIZE));
}

export function clampPageNumber(raw: number | undefined | null, totalPages: number): number {
  const safeTotal = Math.max(1, totalPages);
  if (raw === undefined || raw === null || !Number.isFinite(raw)) {
    return 1;
  }
  return Math.max(1, Math.min(Math.floor(raw), safeTotal));
}

export type PaginatedResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
  continueCursor: string | null;
  isDone: boolean;
};

/**
 * Computes normalized pagination metadata from a slice already filtered & ordered.
 */
export function buildOffsetPage<T>(
  allItems: T[],
  requestedPage: number | undefined,
  requestedPageSize: number | undefined,
): PaginatedResult<T> {
  const pageSize = clampPageSize(requestedPageSize);
  const totalCount = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = clampPageNumber(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const items = allItems.slice(start, start + pageSize);
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;
  return {
    items,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPrevious,
    hasNext,
    continueCursor: hasNext ? String(page + 1) : null,
    isDone: !hasNext,
  };
}

/**
 * Formats metadata for cursor/keyset paginated results where only the visible page
 * was fetched and enriched.
 */
export function buildCursorPage<T>(params: {
  items: T[];
  page?: number;
  pageSize: number;
  totalCount: number;
  continueCursor: string | null;
  isDone: boolean;
}): PaginatedResult<T> {
  const totalCount = Math.max(0, params.totalCount);
  const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));
  const page = clampPageNumber(params.page, totalPages);
  const hasPrevious = page > 1;
  const hasNext = !params.isDone && params.continueCursor !== null;
  return {
    items: params.items,
    page,
    pageSize: params.pageSize,
    totalCount,
    totalPages,
    hasPrevious,
    hasNext,
    continueCursor: params.continueCursor,
    isDone: params.isDone,
  };
}
