'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { useTheme } from 'next-themes';
import { ArrowRight, Loader2, Moon, Plus, Search, Sun } from 'lucide-react';
import { ALL_COMMAND_NAV_ITEMS, QUICK_CREATE_ITEMS } from '@/lib/navigation';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role?: string;
}

interface SearchHit {
  id: string;
  kind: 'Customer' | 'Invoice' | 'Dispatch' | 'Product' | 'Vendor';
  title: string;
  subtitle: string;
  href: string;
  icon: string;
}

export function CommandPalette({ open, onOpenChange, role }: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery('');
      setHits([]);
      setSearching(false);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHits([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const q = encodeURIComponent(trimmed);
        const [custRes, invRes, dispRes, prodRes, vendRes] = await Promise.all([
          fetch(`/api/customers?search=${q}&limit=3`, { signal: controller.signal }),
          fetch(`/api/invoices?search=${q}&limit=3`, { signal: controller.signal }),
          fetch(`/api/dispatch-entries?search=${q}&limit=3`, { signal: controller.signal }),
          fetch(`/api/products?search=${q}&limit=3`, { signal: controller.signal }),
          fetch(`/api/vendors?search=${q}&limit=3`, { signal: controller.signal }),
        ]);

        const [custJson, invJson, dispJson, prodJson, vendJson] = await Promise.all([
          custRes.ok ? custRes.json() : { data: [] },
          invRes.ok ? invRes.json() : { data: [] },
          dispRes.ok ? dispRes.json() : { data: [] },
          prodRes.ok ? prodRes.json() : { data: [] },
          vendRes.ok ? vendRes.json() : { data: [] },
        ]);

        if (controller.signal.aborted) return;

        const next: SearchHit[] = [];

        for (const c of (custJson.data ?? []) as Array<{
          id: string;
          firmName: string;
          state?: string;
        }>) {
          next.push({
            id: `cust-${c.id}`,
            kind: 'Customer',
            title: c.firmName,
            subtitle: c.state || 'Customer',
            href: `/customers/${c.id}`,
            icon: 'groups',
          });
        }

        for (const inv of (invJson.data ?? []) as Array<{
          id: string;
          invoiceNo: string;
          billedToName?: string | null;
          customer?: { firmName?: string };
        }>) {
          const accountName = inv.customer?.firmName;
          const billedTo = inv.billedToName;
          const subtitle =
            billedTo && accountName && billedTo !== accountName
              ? `${billedTo} (Account: ${accountName})`
              : billedTo || accountName || 'Invoice';
          next.push({
            id: `inv-${inv.id}`,
            kind: 'Invoice',
            title: inv.invoiceNo,
            subtitle,
            href: `/invoices/${inv.id}`,
            icon: 'receipt_long',
          });
        }

        for (const d of (dispJson.data ?? []) as Array<{
          id: string;
          challanNo: string;
          customer?: { firmName?: string };
        }>) {
          next.push({
            id: `disp-${d.id}`,
            kind: 'Dispatch',
            title: `Challan #${d.challanNo}`,
            subtitle: d.customer?.firmName || 'Dispatch Entry',
            href: `/dispatch-entries/${d.id}`,
            icon: 'local_shipping',
          });
        }

        for (const p of (prodJson.data ?? []) as Array<{
          id: string;
          name: string;
          line?: { name?: string };
        }>) {
          next.push({
            id: `prod-${p.id}`,
            kind: 'Product',
            title: p.name,
            subtitle: p.line?.name || 'Product',
            href: `/products/${p.id}`,
            icon: 'inventory_2',
          });
        }

        for (const v of (vendJson.data ?? []) as Array<{
          id: string;
          name: string;
          phone?: string;
        }>) {
          next.push({
            id: `vend-${v.id}`,
            kind: 'Vendor',
            title: v.name,
            subtitle: v.phone || 'Vendor',
            href: `/vendors/${v.id}`,
            icon: 'factory',
          });
        }

        setHits(next);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setHits([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  if (!open) return null;

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'light' ? 'dark' : 'light');
    onOpenChange(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="bg-popover border-border text-popover-foreground w-full max-w-lg overflow-hidden rounded-xl border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Global ERP Navigation" className="flex flex-col">
          <div className="border-border flex items-center gap-2.5 border-b px-3.5">
            {searching ? (
              <Loader2 className="text-accent-cyan size-4 shrink-0 animate-spin" aria-hidden />
            ) : (
              <Search className="text-on-surface-variant size-4 shrink-0" aria-hidden />
            )}
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Search customers, invoices, products, or jump to module…"
              className="text-on-surface placeholder:text-on-surface-variant h-11 w-full bg-transparent text-sm outline-none"
            />
            <kbd className="border-border bg-surface-container-high text-on-surface-variant hidden rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline-block">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[380px] overflow-y-auto p-2">
            <Command.Empty className="text-on-surface-variant py-8 text-center text-sm">
              {searching ? 'Searching ERP records…' : 'No matching records, modules, or commands.'}
            </Command.Empty>

            {hits.length > 0 && (
              <Command.Group
                heading="Matching Records"
                className="text-on-surface-variant mb-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:uppercase"
              >
                {hits.map((hit) => (
                  <Command.Item
                    key={hit.id}
                    value={`${query} ${hit.kind} ${hit.title} ${hit.subtitle}`}
                    onSelect={() => navigate(hit.href)}
                    className="aria-selected:bg-surface-container-high aria-selected:text-primary text-on-surface flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="material-symbols-outlined text-accent-cyan shrink-0 text-[18px]">
                        {hit.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{hit.title}</p>
                        <p className="text-on-surface-variant truncate text-xs">{hit.subtitle}</p>
                      </div>
                    </div>
                    <span className="border-border bg-surface-container text-on-surface-variant ml-2 shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium">
                      {hit.kind}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group
              heading="Quick Create"
              className="text-on-surface-variant [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:uppercase"
            >
              {QUICK_CREATE_ITEMS.map((item) => (
                <Command.Item
                  key={item.href}
                  value={`create ${item.label} ${item.description}`}
                  onSelect={() => navigate(item.href)}
                  className="aria-selected:bg-surface-container-high aria-selected:text-primary text-on-surface flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="bg-secondary/15 text-secondary flex size-6 items-center justify-center rounded-md">
                      <Plus className="size-3.5" aria-hidden />
                    </span>
                    <div>
                      <p className="font-medium">{item.label}</p>
                      <p className="text-on-surface-variant text-xs">{item.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="text-on-surface-variant size-3.5 opacity-60" aria-hidden />
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Modules & Pages"
              className="text-on-surface-variant mt-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:uppercase"
            >
              {ALL_COMMAND_NAV_ITEMS.filter(
                (item) => item.href !== '/settings/users' || role === 'admin'
              ).map((item) => (
                <Command.Item
                  key={item.href}
                  value={`${item.group ?? ''} ${item.label} ${item.href}`}
                  onSelect={() => navigate(item.href)}
                  className="aria-selected:bg-surface-container-high aria-selected:text-primary text-on-surface flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                      {item.icon}
                    </span>
                    <span className="font-medium">{item.label}</span>
                  </div>
                  {item.group && (
                    <span className="text-on-surface-variant text-[11px]">{item.group}</span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group
              heading="Preferences"
              className="text-on-surface-variant mt-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:uppercase"
            >
              <Command.Item
                value="toggle theme light dark mode appearance"
                onSelect={toggleTheme}
                className="aria-selected:bg-surface-container-high aria-selected:text-primary text-on-surface flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  {resolvedTheme === 'light' ? (
                    <Moon className="text-accent-cyan size-4" aria-hidden />
                  ) : (
                    <Sun className="text-accent-yellow size-4" aria-hidden />
                  )}
                  <span className="font-medium">
                    Switch to {resolvedTheme === 'light' ? 'Dark' : 'Light'} Mode
                  </span>
                </div>
                <span className="text-on-surface-variant text-[11px]">Theme</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
