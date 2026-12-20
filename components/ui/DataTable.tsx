'use client';

import { Fragment, useEffect, useState } from 'react';
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Download, Rows3, Rows4 } from 'lucide-react';
import { exportToCsv, exportToXlsx, type ExportColumn } from '@/lib/export';
import { cn } from '@/lib/utils';

type Density = 'comfortable' | 'compact';

const DENSITY_STORAGE_KEY = 'digierp-table-density';

export interface TableExportConfig<TData> {
  filename: string;
  sheetName?: string;
  columns: ExportColumn<TData>[];
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  getRowId: (row: TData) => string;
  loading?: boolean;
  skeletonRows?: number;
  /** Rendered in the tbody area when there are no rows and not loading. */
  emptyState?: React.ReactNode;
  /** Navigate/act on a plain row click (ignored when renderExpanded is set). */
  onRowClick?: (row: TData) => void;
  /** When provided, clicking a row toggles an inline expanded panel below it. */
  renderExpanded?: (row: TData) => React.ReactNode;
  /** Footer slot, typically pagination. */
  footer?: React.ReactNode;
  /** Optional CSV / XLSX export configuration for the visible rows. */
  exportConfig?: TableExportConfig<TData>;
  /** Show compact/comfortable density switcher bar. Defaults to true. */
  enableDensityToggle?: boolean;
  className?: string;
}

export function DataTable<TData>({
  columns,
  data,
  getRowId,
  loading = false,
  skeletonRows = 8,
  emptyState,
  onRowClick,
  renderExpanded,
  footer,
  exportConfig,
  enableDensityToggle = true,
  className,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [density, setDensity] = useState<Density>('comfortable');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'compact' || saved === 'comfortable') {
        setDensity(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleDensity = () => {
    setDensity((prev) => {
      const next: Density = prev === 'comfortable' ? 'compact' : 'comfortable';
      try {
        window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId,
  });

  const colCount = columns.length;
  const isEmpty = !loading && data.length === 0;
  const isCompact = density === 'compact';
  const showUtilityBar = Boolean(exportConfig || enableDensityToggle);

  return (
    <div
      className={cn(
        'bg-surface-container-low border-border flex flex-col overflow-hidden rounded-xl border',
        className
      )}
    >
      {showUtilityBar && (
        <div className="border-border bg-surface-container/50 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-xs">
          <span className="text-on-surface-variant font-mono tabular-nums">
            {loading
              ? 'Loading rows…'
              : `${data.length} ${data.length === 1 ? 'record' : 'records'} on page`}
          </span>
          <div className="flex items-center gap-1.5">
            {exportConfig && data.length > 0 && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => exportToCsv(exportConfig.filename, data, exportConfig.columns)}
                  className="border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors"
                  title="Export visible rows as CSV"
                >
                  <Download className="size-3" aria-hidden />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToXlsx(
                      exportConfig.filename,
                      exportConfig.sheetName ?? 'Export',
                      data,
                      exportConfig.columns
                    )
                  }
                  className="border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors"
                  title="Export visible rows as Excel (.xlsx)"
                >
                  <Download className="size-3" aria-hidden />
                  Excel
                </button>
              </>
            )}

            {enableDensityToggle && (
              <button
                type="button"
                onClick={toggleDensity}
                title={
                  isCompact ? 'Switch to comfortable row height' : 'Switch to compact row height'
                }
                aria-label={
                  isCompact ? 'Switch to comfortable row height' : 'Switch to compact row height'
                }
                className="border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors"
              >
                {isCompact ? (
                  <>
                    <Rows3 className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline">Comfortable</span>
                  </>
                ) : (
                  <>
                    <Rows4 className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline">Compact</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="max-h-[72vh] overflow-auto">
        <table
          className={cn('w-full border-collapse text-left', isCompact ? 'text-xs' : 'text-[13px]')}
        >
          <thead className="sticky top-0 z-10">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="bg-surface-container-high border-border text-on-surface-variant border-b text-[11px] font-semibold tracking-wider uppercase"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const align = (header.column.columnDef.meta as { align?: string })?.align;
                  return (
                    <th
                      key={header.id}
                      className={cn(
                        'font-semibold whitespace-nowrap',
                        isCompact ? 'px-3 py-2' : 'px-4 py-2.5',
                        align === 'right' && 'text-right'
                      )}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          disabled={!canSort}
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            'inline-flex items-center gap-1',
                            align === 'right' && 'flex-row-reverse',
                            canSort && 'hover:text-on-surface cursor-pointer'
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && (
                            <span className="material-symbols-outlined text-[15px] leading-none">
                              {sorted === 'asc'
                                ? 'arrow_upward'
                                : sorted === 'desc'
                                  ? 'arrow_downward'
                                  : 'unfold_more'}
                            </span>
                          )}
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-border text-on-surface divide-y">
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: colCount }).map((__, j) => (
                    <td key={j} className={isCompact ? 'px-3 py-2' : 'px-4 py-3'}>
                      <div className="bg-surface-container-high h-4 w-full max-w-[120px] animate-pulse rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : isEmpty ? (
              <tr>
                <td colSpan={colCount} className="p-0">
                  {emptyState}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => {
                const isExpandable = Boolean(renderExpanded);
                const isExpanded = expandedId === row.id;
                const clickable = isExpandable || Boolean(onRowClick);
                return (
                  <Fragment key={row.id}>
                    <tr
                      onClick={
                        clickable
                          ? () =>
                              isExpandable
                                ? setExpandedId(isExpanded ? null : row.id)
                                : onRowClick?.(row.original)
                          : undefined
                      }
                      className={cn(
                        'bg-surface-container-low hover:bg-surface-container transition-colors',
                        clickable && 'cursor-pointer',
                        isExpanded && 'bg-surface-container'
                      )}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const align = (cell.column.columnDef.meta as { align?: string })?.align;
                        return (
                          <td
                            key={cell.id}
                            className={cn(
                              'align-middle',
                              isCompact ? 'px-3 py-1.5' : 'px-4 py-2.5',
                              align === 'right' && 'text-right tabular-nums'
                            )}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                    {isExpandable && isExpanded && (
                      <tr className="bg-surface-container">
                        <td colSpan={colCount} className="border-border border-t px-4 py-3.5">
                          {renderExpanded!(row.original)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
