export interface NavItem {
  label: string;
  href: string;
  icon: string;
  group?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export interface QuickActionItem {
  label: string;
  description: string;
  href: string;
  icon: string;
}

export interface Crumb {
  label: string;
  href?: string;
}

export const DASHBOARD_ITEM: NavItem = { label: 'Dashboard', href: '/', icon: 'dashboard' };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Catalogue',
    items: [
      { label: 'Product Lines', href: '/product-lines', icon: 'category' },
      { label: 'Products', href: '/products', icon: 'inventory_2' },
      { label: 'Catalogue Settings', href: '/catalogue/settings', icon: 'tune' },
    ],
  },
  {
    label: 'Procurement',
    items: [
      { label: 'Vendors', href: '/vendors', icon: 'factory' },
      { label: 'Purchases', href: '/purchases', icon: 'shopping_cart' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { label: 'Inquiries', href: '/inquiries', icon: 'contact_mail' },
      { label: 'Customers', href: '/customers', icon: 'groups' },
      { label: 'Dispatch Entries', href: '/dispatch-entries', icon: 'local_shipping' },
      { label: 'Invoices', href: '/invoices', icon: 'receipt_long' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Payments', href: '/payments', icon: 'payments' },
      { label: 'Customer Ledger', href: '/ledger', icon: 'menu_book' },
    ],
  },
  {
    label: 'Website',
    items: [
      { label: 'Gallery', href: '/gallery', icon: 'photo_library' },
      { label: 'Media Library', href: '/media', icon: 'perm_media' },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = { label: 'Settings', href: '/settings', icon: 'settings' };

export const QUICK_CREATE_ITEMS: QuickActionItem[] = [
  {
    label: 'New Dispatch Entry',
    description: 'Create a customer dispatch challan',
    href: '/dispatch-entries/new',
    icon: 'local_shipping',
  },
  {
    label: 'New Purchase Order',
    description: 'Record a vendor stock purchase',
    href: '/purchases/new',
    icon: 'shopping_cart',
  },
  {
    label: 'New Product Line',
    description: 'Define an ink, machine, or part line',
    href: '/product-lines/new',
    icon: 'category',
  },
  {
    label: 'New Gallery Item',
    description: 'Add a showcase item for the website',
    href: '/gallery/new',
    icon: 'photo_library',
  },
];

export const ALL_COMMAND_NAV_ITEMS: NavItem[] = [
  { ...DASHBOARD_ITEM, group: 'Overview' },
  ...NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))),
  {
    label: 'Application Types',
    href: '/gallery/application-types',
    icon: 'style',
    group: 'Website',
  },
  { ...SETTINGS_ITEM, group: 'System' },
  {
    label: 'Inquiry Ingestion Keys',
    href: '/settings/ingestion-keys',
    icon: 'vpn_key',
    group: 'System',
  },
  {
    label: 'Public API Keys',
    href: '/settings/public-api-keys',
    icon: 'key',
    group: 'System',
  },
  { label: 'Users', href: '/settings/users', icon: 'manage_accounts', group: 'System' },
  { label: 'My Account', href: '/account', icon: 'person', group: 'System' },
];

/** Named sub-route segments that get a friendly breadcrumb label. */
const SEGMENT_LABELS: Record<string, string> = {
  new: 'New',
  ledger: 'Ledger',
  'application-types': 'Application Types',
  'ingestion-keys': 'Ingestion Keys',
  'public-api-keys': 'Public API Keys',
  users: 'Users',
};

function titleCase(segment: string) {
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

/** The single matcher: which group+item owns a pathname (longest href wins). */
function matchNav(pathname: string): { group: NavGroup; item: NavItem } | null {
  let match: { group: NavGroup; item: NavItem } | null = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        if (!match || item.href.length > match.item.href.length) {
          match = { group, item };
        }
      }
    }
  }
  return match;
}

/** Label of the group that owns the current route, or null (Dashboard/Settings/other). */
export function findActiveGroup(pathname: string): string | null {
  return matchNav(pathname)?.group.label ?? null;
}

/**
 * Derive a breadcrumb trail from a pathname using the nav model.
 * Group > Module > [sub-route]. Unknown dynamic segments (record ids) render
 * as "Details"; detail pages supply their real record number in later phases.
 */
export function buildBreadcrumbs(pathname: string): Crumb[] {
  if (pathname === '/') return [{ label: 'Dashboard' }];
  if (pathname.startsWith('/settings')) {
    const rest = pathname.slice('/settings'.length).split('/').filter(Boolean);
    const crumbs: Crumb[] = [{ label: 'Settings', href: rest.length ? '/settings' : undefined }];
    rest.forEach((seg) => {
      crumbs.push({ label: SEGMENT_LABELS[seg] ?? titleCase(seg) });
    });
    return crumbs;
  }

  const matched = matchNav(pathname);
  if (matched) {
    const { group, item } = matched;
    const rest = pathname.slice(item.href.length).split('/').filter(Boolean);
    const crumbs: Crumb[] = [
      { label: group.label },
      { label: item.label, href: rest.length ? item.href : undefined },
    ];
    rest.forEach((seg) => {
      crumbs.push({ label: SEGMENT_LABELS[seg] ?? 'Details' });
    });
    return crumbs;
  }

  const first = pathname.split('/').filter(Boolean)[0] ?? '';
  return [{ label: titleCase(first) }];
}
