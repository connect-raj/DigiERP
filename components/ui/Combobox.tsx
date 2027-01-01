'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
}

interface ComboboxProps {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Optional reset value (e.g. "ALL" or "" for filter bars). */
  resetValue?: string;
  resetLabel?: string;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
}

export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No matches found.',
  disabled = false,
  invalid = false,
  resetValue,
  resetLabel,
  className,
  triggerClassName,
  ariaLabel,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? options.filter(
          (opt) =>
            opt.label.toLowerCase().includes(q) ||
            (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
            (opt.group && opt.group.toLowerCase().includes(q))
        )
      : options;

    if (resetValue !== undefined && resetLabel) {
      const matchesReset = !q || resetLabel.toLowerCase().includes(q);
      if (matchesReset) {
        return [{ value: resetValue, label: resetLabel }, ...base];
      }
    }
    return base;
  }, [options, query, resetValue, resetLabel]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHighlightedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleSelect = (val: string) => {
    onValueChange(val);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filtered[highlightedIndex]) {
      e.preventDefault();
      handleSelect(filtered[highlightedIndex].value);
    }
  };

  const displayLabel =
    selected?.label ??
    (resetValue !== undefined && resetValue !== '' && value === resetValue ? resetLabel : null);

  const showClearButton =
    !disabled && resetValue !== undefined && value !== resetValue && value !== '';

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          data-invalid={invalid || undefined}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            'bg-surface-container border-border text-on-surface focus:border-ring data-[invalid]:border-status-error flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-50',
            showClearButton && 'pr-12',
            triggerClassName
          )}
        >
          <span className={cn('truncate', !displayLabel && 'text-on-surface-variant')}>
            {displayLabel || placeholder}
          </span>
          <ChevronsUpDown
            className="text-on-surface-variant size-3.5 shrink-0 opacity-70"
            aria-hidden
          />
        </button>

        {showClearButton && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onValueChange(resetValue);
            }}
            aria-label="Clear selection"
            className="text-on-surface-variant hover:text-on-surface absolute right-7 rounded p-0.5 transition-colors"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="bg-popover border-border text-popover-foreground absolute left-0 z-50 mt-1.5 w-full min-w-[240px] overflow-hidden rounded-xl border shadow-xl"
          onKeyDown={handleKeyDown}
        >
          <div className="border-border flex items-center gap-2 border-b px-3">
            <Search className="text-on-surface-variant size-3.5 shrink-0" aria-hidden />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder={searchPlaceholder}
              className="text-on-surface placeholder:text-on-surface-variant h-9 w-full bg-transparent text-xs outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-on-surface-variant hover:text-on-surface"
                aria-label="Clear search"
              >
                <X className="size-3" aria-hidden />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="text-on-surface-variant py-6 text-center text-xs">{emptyMessage}</p>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                const prevGroup = idx > 0 ? filtered[idx - 1].group : undefined;
                const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);

                return (
                  <React.Fragment key={`${opt.value}-${idx}`}>
                    {showGroupHeader && (
                      <div className="text-on-surface-variant px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wider uppercase">
                        {opt.group}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                        isHighlighted
                          ? 'bg-surface-container-high text-primary'
                          : 'text-on-surface hover:bg-surface-container-high'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{opt.label}</p>
                        {opt.sublabel && (
                          <p className="text-on-surface-variant truncate text-[11px]">
                            {opt.sublabel}
                          </p>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="text-accent-cyan size-3.5 shrink-0" aria-hidden />
                      )}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
