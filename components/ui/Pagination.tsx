'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPageChange,
}: PaginationProps) {
  if (total === 0) return null;

  return (
    <footer className="border-border bg-surface-container/70 mt-auto flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs">
      <span className="text-on-surface-variant font-mono tabular-nums">
        Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page === 1}
          aria-label="Previous page"
          className="border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex size-7 items-center justify-center rounded-md border transition-colors disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="text-on-surface-variant px-2 font-mono tabular-nums">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page === totalPages}
          aria-label="Next page"
          className="border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex size-7 items-center justify-center rounded-md border transition-colors disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </footer>
  );
}
