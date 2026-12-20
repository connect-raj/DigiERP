import { cn } from '@/lib/utils';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn('bg-surface-container-high animate-pulse rounded-md', className)}
      {...props}
    />
  );
}

function StatStripSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  const gridCols =
    count === 3
      ? 'sm:grid-cols-3'
      : count === 2
        ? 'sm:grid-cols-2'
        : 'sm:grid-cols-2 xl:grid-cols-4';

  return (
    <div
      data-slot="stat-strip-skeleton"
      className={cn('grid grid-cols-1 gap-3.5', gridCols, className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-surface-container-low border-border rounded-xl border p-4">
          <div className="flex items-center gap-2">
            <Skeleton className="size-7 rounded-lg" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="mt-3.5 h-7 w-28" />
          <Skeleton className="mt-3 h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

function TableRowsSkeleton({
  rows = 6,
  cols = 5,
  rightAlignedLast = true,
}: {
  rows?: number;
  cols?: number;
  rightAlignedLast?: boolean;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx} data-slot="table-row-skeleton">
          {Array.from({ length: cols }).map((__, colIdx) => {
            const isLast = rightAlignedLast && colIdx === cols - 1;
            return (
              <td key={colIdx} className="px-4 py-3">
                <Skeleton
                  className={cn(
                    'h-4',
                    colIdx === 0 ? 'w-32 max-w-full' : 'w-20 max-w-full',
                    isLast && 'ml-auto w-16'
                  )}
                />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

function TableCardSkeleton({
  rows = 8,
  cols = 5,
  showToolbar = true,
  statCount = 0,
}: {
  rows?: number;
  cols?: number;
  showToolbar?: boolean;
  statCount?: number;
}) {
  return (
    <div data-slot="table-card-skeleton" className="flex flex-col gap-5">
      {statCount > 0 && <StatStripSkeleton count={statCount} />}

      {showToolbar && (
        <div className="bg-surface-container-low border-border flex flex-col gap-3 rounded-xl border p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-full sm:w-[280px]" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-28" />
          </div>
          <Skeleton className="h-9 w-32" />
        </div>
      )}

      <div className="bg-surface-container-low border-border overflow-hidden rounded-xl border">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-surface-container-high border-border border-b">
                {Array.from({ length: cols }).map((_, i) => (
                  <th key={i} className="px-4 py-3">
                    <Skeleton className={cn('h-3 w-20', i === cols - 1 && 'ml-auto w-14')} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              <TableRowsSkeleton rows={rows} cols={cols} />
            </tbody>
          </table>
        </div>
        <div className="border-border bg-surface-container/70 flex items-center justify-between border-t px-4 py-3">
          <Skeleton className="h-3.5 w-36" />
          <div className="flex items-center gap-2">
            <Skeleton className="size-7 rounded-md" />
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="size-7 rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailPageSkeleton({
  kpiCount = 3,
  cards = 2,
  showTable = true,
}: {
  kpiCount?: number;
  cards?: number;
  showTable?: boolean;
}) {
  return (
    <div data-slot="detail-page-skeleton" className="flex flex-col gap-5 pb-12">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-lg" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-64" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      {kpiCount > 0 && <StatStripSkeleton count={kpiCount} />}

      {/* Detail cards grid */}
      <div className={cn('grid grid-cols-1 gap-4', cards > 1 && 'lg:grid-cols-2')}>
        {Array.from({ length: cards }).map((_, cardIdx) => (
          <div
            key={cardIdx}
            className="bg-surface-container-low border-border overflow-hidden rounded-xl border"
          >
            <div className="border-border bg-surface-container/60 border-b px-4 py-3">
              <Skeleton className="h-4 w-36" />
            </div>
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((__, rowIdx) => (
                <div key={rowIdx} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-4 w-40" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {showTable && (
        <div className="bg-surface-container-low border-border overflow-hidden rounded-xl border">
          <div className="border-border bg-surface-container/60 border-b px-4 py-3">
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-surface-container-high border-border border-b">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <th key={i} className="px-4 py-2.5">
                      <Skeleton className={cn('h-3 w-20', i === 4 && 'ml-auto')} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                <TableRowsSkeleton rows={4} cols={5} />
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function FormPageSkeleton({
  sections = 2,
  fieldsPerSection = 4,
}: {
  sections?: number;
  fieldsPerSection?: number;
}) {
  return (
    <div data-slot="form-page-skeleton" className="flex flex-col gap-5 pb-20">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
      </div>

      {Array.from({ length: sections }).map((_, secIdx) => (
        <div key={secIdx} className="bg-surface-container-low border-border rounded-xl border p-5">
          <Skeleton className="mb-4 h-4 w-40" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: fieldsPerSection }).map((__, fieldIdx) => (
              <div key={fieldIdx} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function MediaGridSkeleton({
  count = 12,
  className = 'grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div data-slot="media-grid-skeleton" className={cn('grid', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-square w-full rounded-lg" />
      ))}
    </div>
  );
}

function LedgerSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      data-slot="ledger-skeleton"
      className="bg-surface-container-low border-border overflow-hidden rounded-xl border"
    >
      <div className="border-border bg-surface-container/60 flex items-center justify-between gap-4 border-b px-4 py-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-44" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-surface-container-high border-border border-b">
              {Array.from({ length: 6 }).map((_, i) => (
                <th key={i} className="px-4 py-2.5">
                  <Skeleton className={cn('h-3 w-20', i >= 3 && 'ml-auto w-16')} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            <TableRowsSkeleton rows={rows} cols={6} />
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div data-slot="dashboard-skeleton" className="flex flex-col gap-5">
      <StatStripSkeleton count={6} className="xl:grid-cols-3" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {['Sales Trend', 'Top Product Lines'].map((title) => (
          <section
            key={title}
            className="bg-surface-container-low border-border overflow-hidden rounded-xl border"
          >
            <div className="border-border bg-surface-container/60 flex items-center justify-between border-b px-4 py-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <div className="p-4">
              <Skeleton className="h-[260px] w-full rounded-lg" />
            </div>
          </section>
        ))}
      </div>

      <section className="bg-surface-container-low border-border overflow-hidden rounded-xl border">
        <div className="border-border bg-surface-container/60 flex items-center justify-between border-b px-4 py-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <div className="space-y-3 p-4">
          <Skeleton className="h-3 w-full rounded-full" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, cardIdx) => (
          <section
            key={cardIdx}
            className="bg-surface-container-low border-border overflow-hidden rounded-xl border"
          >
            <div className="border-border bg-surface-container/60 flex items-center justify-between border-b px-4 py-3">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((__, rowIdx) => (
                <div key={rowIdx} className="flex items-center justify-between gap-3">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export {
  Skeleton,
  StatStripSkeleton,
  TableRowsSkeleton,
  TableCardSkeleton,
  DetailPageSkeleton,
  FormPageSkeleton,
  MediaGridSkeleton,
  LedgerSkeleton,
  DashboardSkeleton,
};
