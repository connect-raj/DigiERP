import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ActiveFilterChip {
  key: string;
  label: string;
  onClear: () => void;
}

interface ListToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Module-specific filter controls (selects, date ranges, segmented buttons). */
  filters?: React.ReactNode;
  /** Primary action(s), e.g. a "New" button. */
  actions?: React.ReactNode;
  /** Active filter badges shown below the controls row with remove buttons. */
  activeFilters?: ActiveFilterChip[];
  /** Clear all active filters + search at once. */
  onClearAll?: () => void;
  className?: string;
}

/**
 * Consistent ERP list toolbar: search input + module-specific filter slot + actions,
 * plus optional removable active filter chips.
 */
export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  actions,
  activeFilters,
  onClearAll,
  className,
}: ListToolbarProps) {
  const hasActiveChips = Boolean(activeFilters && activeFilters.length > 0);

  return (
    <div
      className={cn(
        'bg-surface-container-low border-border flex flex-col gap-2.5 rounded-xl border p-3',
        className
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-[280px]">
            <Search
              className="text-on-surface-variant pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="bg-surface-container border-border text-on-surface placeholder:text-on-surface-variant focus:border-ring focus:ring-ring/20 h-9 w-full rounded-lg border pr-8 pl-9 text-sm transition-colors focus:ring-2 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="text-on-surface-variant hover:text-on-surface absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 transition-colors"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
          {filters}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>

      {hasActiveChips && (
        <div className="border-border flex flex-wrap items-center gap-1.5 border-t pt-2.5">
          <span className="text-on-surface-variant mr-1 text-[11px] font-medium">Active:</span>
          {activeFilters!.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="bg-surface-container-high border-border text-on-surface hover:border-ring/50 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors"
            >
              <span>{chip.label}</span>
              <X className="text-on-surface-variant size-3" aria-hidden />
            </button>
          ))}
          {onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-accent-cyan ml-1 text-xs font-medium hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FilterSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'bg-surface-container border-border text-on-surface focus:border-ring h-9 cursor-pointer rounded-lg border px-3 text-sm transition-colors focus:outline-none',
        className
      )}
      {...props}
    />
  );
}
