"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/ui";

export interface PaginationControlsProps {
  page: number;
  totalPages: number;
  hasPrevious?: boolean;
  hasNext?: boolean;
  onPrevious: () => void;
  onNext: () => void;
  className?: string;
}

/**
 * Reusable Abay Chess pagination bar:
 * `Previous    1 / N    Next`
 * Automatically hidden when only 1 page (or empty results) exists.
 */
export function PaginationControls({
  page,
  totalPages,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  className,
}: PaginationControlsProps) {
  if (!Number.isFinite(totalPages) || totalPages <= 1) {
    return null;
  }

  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safePage = Math.max(1, Math.min(Math.floor(page), safeTotal));
  const canGoPrev = hasPrevious ?? safePage > 1;
  const canGoNext = hasNext ?? safePage < safeTotal;

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex items-center justify-center gap-3 sm:gap-4 pt-3 pb-1 select-none",
        className,
      )}
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!canGoPrev}
        onClick={onPrevious}
        aria-label="Previous page"
        className="h-9 min-w-[92px] gap-1.5 rounded-lg border-border/70 bg-card/60 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/60 disabled:opacity-40"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
        <span>Previous</span>
      </Button>

      <span
        aria-live="polite"
        className="min-w-[56px] text-center text-xs sm:text-sm font-medium tabular-nums text-muted-foreground"
      >
        <span className="text-foreground font-semibold">{safePage}</span>
        <span className="mx-1.5 text-muted-foreground/60">/</span>
        <span>{safeTotal}</span>
      </span>

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!canGoNext}
        onClick={onNext}
        aria-label="Next page"
        className="h-9 min-w-[92px] gap-1.5 rounded-lg border-border/70 bg-card/60 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/60 disabled:opacity-40"
      >
        <span>Next</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </Button>
    </nav>
  );
}
