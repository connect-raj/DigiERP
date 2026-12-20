import { describe, it, expect } from 'vitest';
import {
  ALL_COMMAND_NAV_ITEMS,
  QUICK_CREATE_ITEMS,
  buildBreadcrumbs,
  findActiveGroup,
} from './navigation';

describe('navigation helpers', () => {
  it('finds active group for nested module routes', () => {
    expect(findActiveGroup('/invoices')).toBe('Sales');
    expect(findActiveGroup('/invoices/new')).toBe('Sales');
    expect(findActiveGroup('/catalogue/settings')).toBe('Catalogue');
    expect(findActiveGroup('/')).toBeNull();
    expect(findActiveGroup('/settings')).toBeNull();
  });

  it('builds breadcrumbs for dashboard, settings sub-routes, and module details', () => {
    expect(buildBreadcrumbs('/')).toEqual([{ label: 'Dashboard' }]);
    expect(buildBreadcrumbs('/settings')).toEqual([{ label: 'Settings', href: undefined }]);
    expect(buildBreadcrumbs('/settings/ingestion-keys')).toEqual([
      { label: 'Settings', href: '/settings' },
      { label: 'Ingestion Keys' },
    ]);
    expect(buildBreadcrumbs('/invoices/123')).toEqual([
      { label: 'Sales' },
      { label: 'Invoices', href: '/invoices' },
      { label: 'Details' },
    ]);
    expect(buildBreadcrumbs('/customers/42/ledger')).toEqual([
      { label: 'Sales' },
      { label: 'Customers', href: '/customers' },
      { label: 'Details' },
      { label: 'Ledger' },
    ]);
  });

  it('exposes quick create and command palette navigation items', () => {
    expect(QUICK_CREATE_ITEMS.length).toBeGreaterThanOrEqual(4);
    expect(QUICK_CREATE_ITEMS.some((i) => i.href === '/dispatch-entries/new')).toBe(true);
    expect(ALL_COMMAND_NAV_ITEMS.some((i) => i.href === '/' && i.group === 'Overview')).toBe(true);
    expect(ALL_COMMAND_NAV_ITEMS.some((i) => i.href === '/settings/public-api-keys')).toBe(true);
  });
});
