'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { SessionUser } from '@/components/DashboardShell';
import { RegistrationMark } from '@/components/ui/RegistrationMark';
import {
  DASHBOARD_ITEM,
  NAV_GROUPS,
  SETTINGS_ITEM,
  findActiveGroup,
  type NavItem,
} from '@/lib/navigation';
import { cn } from '@/lib/utils';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  user?: SessionUser | null;
}

export default function Sidebar({
  isOpen = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
  user,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const activeGroup = findActiveGroup(pathname);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NAV_GROUPS.map((g) => [g.label, true]))
  );

  // Ensure the active route's group is always visible when navigating.
  useEffect(() => {
    if (activeGroup) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpenGroups((prev) => (prev[activeGroup] ? prev : { ...prev, [activeGroup]: true }));
    }
  }, [activeGroup, pathname]);

  const isItemActive = (item: NavItem) =>
    item.href === '/'
      ? pathname === '/'
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Failed to log out', error);
    }
    router.push('/login');
  };

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const renderLink = (item: NavItem) => {
    const active = isItemActive(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClose}
        title={collapsed ? item.label : undefined}
        className={cn(
          'group relative flex h-8.5 w-full cursor-pointer items-center rounded-md border-l-2 transition-colors',
          collapsed ? 'lg:justify-center lg:border-l-0 lg:px-0' : '',
          'gap-2.5 px-2.5',
          active
            ? 'bg-surface-container-high text-primary border-accent-cyan font-medium shadow-[inset_0_0_0_1px_var(--border)]'
            : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container border-transparent'
        )}
      >
        <span
          className={cn(
            'material-symbols-outlined shrink-0 text-[18px]',
            active ? 'text-accent-cyan' : 'text-on-surface-variant group-hover:text-on-surface'
          )}
          style={active ? { fontVariationSettings: "'FILL' 1" } : {}}
        >
          {item.icon}
        </span>
        <span className={cn('truncate text-[13px]', collapsed && 'lg:hidden')}>{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-45 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <nav
        aria-label="Primary Navigation"
        className={cn(
          'border-border bg-surface-container-low text-on-surface fixed top-0 left-0 z-50 flex h-full flex-col border-r transition-all duration-200 ease-in-out',
          'w-[248px]',
          collapsed && 'lg:w-[64px]',
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Header matching Header h-14 */}
        <div
          className={cn(
            'border-border flex h-14 shrink-0 items-center border-b px-4',
            collapsed && 'lg:justify-center lg:px-0'
          )}
        >
          <Link
            href="/"
            onClick={onClose}
            className="flex items-center gap-2.5 overflow-hidden"
            title="DigiERP Dashboard"
          >
            <div className="bg-surface-container border-border flex size-8 shrink-0 items-center justify-center rounded-lg border">
              <RegistrationMark size="sm" />
            </div>
            <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
              <div className="flex items-center gap-1.5">
                <span className="font-heading text-primary text-sm font-semibold tracking-tight">
                  DigiERP
                </span>
                <span className="border-border bg-surface-container-high text-on-surface-variant py-0.2 rounded border px-1 text-[9px] font-semibold tracking-wider uppercase">
                  ERP
                </span>
              </div>
              <p className="text-on-surface-variant truncate text-[10px] leading-none">
                InkStream Dist.
              </p>
            </div>
          </Link>
        </div>

        {/* Scrollable module navigation */}
        <div
          className={cn(
            'hide-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto py-3',
            collapsed ? 'px-3 lg:px-2' : 'px-3'
          )}
        >
          {renderLink(DASHBOARD_ITEM)}

          {NAV_GROUPS.map((group) => {
            const expanded = openGroups[group.label] ?? true;
            return (
              <div key={group.label} className="mt-3">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={expanded}
                  className={cn(
                    'text-on-surface-variant hover:text-on-surface flex h-6 w-full items-center justify-between rounded px-2 transition-colors',
                    collapsed && 'lg:hidden'
                  )}
                >
                  <span className="text-[10px] font-semibold tracking-widest uppercase">
                    {group.label}
                  </span>
                  <ChevronRight
                    className={cn(
                      'size-3.5 transition-transform duration-150',
                      expanded && 'rotate-90'
                    )}
                    aria-hidden
                  />
                </button>

                {collapsed && (
                  <div className="bg-border mx-2 my-2 hidden h-px lg:block" aria-hidden />
                )}

                {(expanded || collapsed) && (
                  <ul
                    className={cn(
                      'mt-0.5 flex w-full flex-col gap-0.5',
                      !expanded && collapsed && 'hidden lg:flex'
                    )}
                  >
                    {group.items.map(renderLink)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {/* Pinned footer */}
        <div
          className={cn(
            'border-border flex shrink-0 flex-col gap-0.5 border-t py-2.5',
            collapsed ? 'px-3 lg:px-2' : 'px-3'
          )}
        >
          {user && (
            <Link
              href="/account"
              title={`${user.username} (${user.role})`}
              className={cn(
                'bg-surface-container border-border hover:bg-surface-container-high mb-1.5 flex items-center gap-2.5 rounded-lg border px-2.5 py-2',
                collapsed && 'lg:justify-center lg:px-0'
              )}
            >
              <span className="bg-accent-cyan/15 text-accent-cyan flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold uppercase">
                {user.username.slice(0, 2)}
              </span>
              <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
                <p className="text-on-surface truncate text-xs font-medium">{user.username}</p>
                <p className="text-on-surface-variant truncate text-[10px] uppercase">
                  {user.role}
                </p>
              </div>
            </Link>
          )}

          {renderLink(SETTINGS_ITEM)}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={cn(
                'text-on-surface-variant hover:text-on-surface hover:bg-surface-container hidden h-8.5 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 transition-colors lg:flex',
                collapsed && 'justify-center px-0'
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4 shrink-0" aria-hidden />
              ) : (
                <>
                  <PanelLeftClose className="size-4 shrink-0" aria-hidden />
                  <span className="text-[13px]">Collapse</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className={cn(
              'text-on-surface-variant hover:text-status-error hover:bg-status-error/10 flex h-8.5 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left transition-colors',
              collapsed && 'lg:justify-center lg:px-0'
            )}
          >
            <LogOut className="size-4 shrink-0" aria-hidden />
            <span className={cn('text-[13px]', collapsed && 'lg:hidden')}>Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
}
