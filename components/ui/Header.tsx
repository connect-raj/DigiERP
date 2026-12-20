'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Home,
  Menu,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import { useBreadcrumbOverride } from '@/components/BreadcrumbContext';
import type { SessionUser } from '@/components/DashboardShell';
import { ThemeToggle } from '@/components/ThemeToggle';
import { buildBreadcrumbs, QUICK_CREATE_ITEMS } from '@/lib/navigation';
import { getFinancialYearLabel } from '@/lib/period';
import { cn } from '@/lib/utils';

interface HeaderProps {
  onToggleSidebar?: () => void;
  onOpenCommand?: () => void;
  user?: SessionUser | null;
}

export default function Header({ onToggleSidebar, onOpenCommand, user }: HeaderProps) {
  const pathname = usePathname();
  const financialYearLabel = getFinancialYearLabel();
  const overrideLabel = useBreadcrumbOverride();
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const quickMenuRef = useRef<HTMLDivElement>(null);

  const crumbs = buildBreadcrumbs(pathname).map((crumb, idx, arr) => {
    if (overrideLabel && idx === arr.length - 1 && crumb.label === 'Details') {
      return { ...crumb, label: overrideLabel };
    }
    return crumb;
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuickMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!quickMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [quickMenuOpen]);

  return (
    <header className="border-border bg-surface-container-low/90 text-on-surface sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between gap-3 border-b px-4 backdrop-blur-md sm:px-5 lg:px-6">
      {/* Left: Mobile drawer button + Breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="border-border bg-surface-container text-on-surface-variant hover:text-on-surface inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors lg:hidden"
          title="Toggle navigation"
          aria-label="Toggle navigation"
        >
          <Menu className="size-4" aria-hidden />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
          <ol className="flex min-w-0 items-center gap-1 text-sm">
            <li className="hidden items-center sm:flex">
              <Link
                href="/"
                className="text-on-surface-variant hover:text-on-surface rounded p-1 transition-colors"
                title="Dashboard"
              >
                <Home className="size-3.5" aria-hidden />
              </Link>
              <ChevronRight className="text-on-surface-variant/50 size-3.5" aria-hidden />
            </li>
            {crumbs.map((crumb, i) => {
              const isLast = i === crumbs.length - 1;
              return (
                <li key={`${crumb.label}-${i}`} className="flex min-w-0 items-center gap-1">
                  {!isLast && crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="text-on-surface-variant hover:text-on-surface truncate px-1 text-xs font-medium transition-colors sm:text-[13px]"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={cn(
                        'truncate px-1',
                        isLast
                          ? 'font-heading text-primary max-w-[220px] text-sm font-semibold tracking-tight sm:max-w-[340px] sm:text-[15px]'
                          : 'text-on-surface-variant text-xs font-medium sm:text-[13px]'
                      )}
                      title={crumb.label}
                    >
                      {crumb.label}
                    </span>
                  )}
                  {!isLast && (
                    <ChevronRight
                      className="text-on-surface-variant/50 size-3.5 shrink-0"
                      aria-hidden
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Right: Command search, Quick Create, FY pill, Theme Toggle, Settings, Operator */}
      <div className="flex shrink-0 items-center gap-2">
        {onOpenCommand && (
          <>
            <button
              type="button"
              onClick={onOpenCommand}
              className="border-border bg-surface-container text-on-surface-variant hover:border-ring/50 hover:text-on-surface hidden h-8 items-center gap-2.5 rounded-lg border px-2.5 text-xs transition-colors md:inline-flex"
              title="Search records & modules (Ctrl+K)"
            >
              <Search className="size-3.5" aria-hidden />
              <span>Search ERP…</span>
              <kbd className="border-border bg-surface-container-high text-on-surface-variant rounded border px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={onOpenCommand}
              aria-label="Quick search"
              title="Quick search (Ctrl+K)"
              className="border-border bg-surface-container text-on-surface-variant hover:text-on-surface inline-flex size-8 items-center justify-center rounded-lg border transition-colors md:hidden"
            >
              <Search className="size-4" aria-hidden />
            </button>
          </>
        )}

        {/* Quick Create Dropdown */}
        <div className="relative" ref={quickMenuRef}>
          <button
            type="button"
            onClick={() => setQuickMenuOpen((prev) => !prev)}
            aria-expanded={quickMenuOpen}
            aria-haspopup="menu"
            className="bg-primary text-on-primary hover:bg-primary/90 inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors"
          >
            <Plus className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">New</span>
            <ChevronDown className="size-3 opacity-75" aria-hidden />
          </button>

          {quickMenuOpen && (
            <div
              role="menu"
              className="bg-popover border-border text-popover-foreground absolute right-0 mt-1.5 w-64 overflow-hidden rounded-xl border p-1.5 shadow-xl"
            >
              <p className="text-on-surface-variant px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase">
                Quick Create
              </p>
              {QUICK_CREATE_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setQuickMenuOpen(false)}
                  className="hover:bg-surface-container-high flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors"
                >
                  <span className="material-symbols-outlined text-accent-cyan mt-0.5 text-[18px]">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-on-surface text-xs font-medium">{item.label}</p>
                    <p className="text-on-surface-variant truncate text-[11px]">
                      {item.description}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Fiscal Year Badge */}
        <span
          className="border-border bg-surface-container text-on-surface-variant hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-xs font-medium sm:inline-flex"
          title="Current Financial Year"
        >
          <Calendar className="text-accent-cyan size-3.5" aria-hidden />
          <span>{financialYearLabel}</span>
        </span>

        {/* Light / Dark Mode Toggle */}
        <ThemeToggle variant="icon" />

        {/* Company Settings shortcut */}
        <Link
          href="/settings"
          title="Company Settings"
          aria-label="Company Settings"
          className="border-border bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high inline-flex size-8 items-center justify-center rounded-lg border transition-colors"
        >
          <Settings className="size-4" aria-hidden />
        </Link>

        {/* Signed-in operator chip */}
        {user && (
          <div
            title={`Signed in as ${user.username} (${user.role})`}
            className="border-border bg-surface-container hidden h-8 items-center gap-2 rounded-lg border px-2.5 xl:inline-flex"
          >
            <span className="bg-accent-cyan/15 text-accent-cyan flex size-5 items-center justify-center rounded-full text-[10px] font-bold uppercase">
              {user.username.slice(0, 2)}
            </span>
            <span className="text-on-surface max-w-[100px] truncate text-xs font-medium">
              {user.username}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
