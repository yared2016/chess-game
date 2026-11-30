// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { PaginationControls } from "../pagination-controls";
import {
  clampBoundPageMeta,
  createInitialPaginationState,
  resolvePaginationStateForKey,
  stepPaginationNext,
  stepPaginationPrevious,
} from "@/hooks/use-cursor-pagination";

describe("PaginationControls", () => {
  test("hides pagination when only one page or zero items exist", () => {
    const single = renderToStaticMarkup(
      <PaginationControls
        page={1}
        totalPages={1}
        hasPrevious={false}
        hasNext={false}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(single).toBe("");

    const zero = renderToStaticMarkup(
      <PaginationControls
        page={1}
        totalPages={0}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(zero).toBe("");
  });

  test("renders Previous 1 / 4 Next with correct disabled boundary attributes", () => {
    const pageOneHtml = renderToStaticMarkup(
      <PaginationControls
        page={1}
        totalPages={4}
        hasPrevious={false}
        hasNext={true}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(pageOneHtml).toContain("Previous");
    expect(pageOneHtml).toContain("Next");
    expect(pageOneHtml).toContain(">1<");
    expect(pageOneHtml).toContain(">4<");
    expect(pageOneHtml).toMatch(/disabled[^>]*aria-label="Previous page"|aria-label="Previous page"[^>]*disabled/);

    const lastPageHtml = renderToStaticMarkup(
      <PaginationControls
        page={4}
        totalPages={4}
        hasPrevious={true}
        hasNext={false}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(lastPageHtml).toContain(">4<");
    expect(lastPageHtml).toMatch(/disabled[^>]*aria-label="Next page"|aria-label="Next page"[^>]*disabled/);
  });
});

describe("useCursorPagination state machine", () => {
  test("maintains cursor stack and automatically resets to page 1 when filterKey changes", () => {
    let state = createInitialPaginationState("all:");
    expect(state.page).toBe(1);
    expect(state.cursors[0]).toBeNull();

    state = stepPaginationNext(state, "all:", "cursor_page_2");
    expect(state.page).toBe(2);
    expect(state.cursors[1]).toBe("cursor_page_2");

    state = stepPaginationNext(state, "all:", "cursor_page_3");
    expect(state.page).toBe(3);
    expect(state.cursors[2]).toBe("cursor_page_3");

    state = stepPaginationPrevious(state, "all:");
    expect(state.page).toBe(2);
    expect(state.cursors[1]).toBe("cursor_page_2");

    // Search or filter change must immediately reset to page 1 with null cursor
    const resetState = resolvePaginationStateForKey(state, "win:blitz");
    expect(resetState.page).toBe(1);
    expect(resetState.cursors).toEqual([null]);
  });

  test("clampBoundPageMeta clamps stale higher page when live updates reduce totalPages", () => {
    const bound = clampBoundPageMeta(4, {
      page: 2,
      totalPages: 2,
      totalCount: 15,
      hasPrevious: true,
      hasNext: false,
      continueCursor: null,
    });
    expect(bound.page).toBe(2);
    expect(bound.totalPages).toBe(2);
    expect(bound.hasPrevious).toBe(true);
    expect(bound.hasNext).toBe(false);
  });
});
