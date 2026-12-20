'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Truck,
  Wallet,
} from 'lucide-react';
import SalesChart from './_components/dashboard/SalesChart';
import TopProductLineChart from './_components/dashboard/TopProductLineChart';
import LowStockAlerts from './_components/dashboard/LowStockAlerts';
import ReceivablesAging from './_components/dashboard/ReceivablesAging';
import EmptyState from './_components/dashboard/EmptyState';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import type { ActivityType, DashboardPeriod, DashboardResponse } from './_lib/dashboard-types';

function formatINR(val: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(val);
}

function formatDateTime(val: string) {
  return new Date(val).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ACTIVITY_ICON: Record<ActivityType, string> = {
  dispatch: 'local_shipping',
  invoice: 'receipt_long',
  payment: 'payments',
  purchase: 'shopping_cart',
};

const ACTIVITY_TONE: Record<ActivityType, string> = {
  dispatch: 'bg-status-info/10 text-status-info',
  invoice: 'bg-primary/10 text-primary',
  payment: 'bg-status-success/10 text-status-success',
  purchase: 'bg-status-warning/10 text-status-warning',
};

const ACTIVITY_ROUTE: Record<ActivityType, string> = {
  dispatch: '/dispatch-entries',
  invoice: '/invoices',
  payment: '/payments',
  purchase: '/purchases',
};

function ChangeIndicator({ changePct }: { changePct: number | null }) {
  if (changePct == null) return null;
  const flat = Math.abs(changePct) < 0.05;
  const up = changePct > 0;
  const toneClass = flat
    ? 'bg-surface-container-high text-on-surface-variant'
    : up
      ? 'bg-status-success/10 text-status-success'
      : 'bg-status-error/10 text-status-error';

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${toneClass}`}
      title="vs. previous period"
    >
      {flat ? (
        <Minus className="size-3" aria-hidden />
      ) : up ? (
        <ArrowUpRight className="size-3" aria-hidden />
      ) : (
        <ArrowDownRight className="size-3" aria-hidden />
      )}
      {Math.abs(changePct).toFixed(1)}%
    </span>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
  tone = 'primary',
  href,
  actionLabel,
  note,
  changePct,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'primary' | 'success' | 'error' | 'warning' | 'info';
  href?: string;
  actionLabel?: string;
  note?: string;
  changePct?: number | null;
}) {
  const router = useRouter();

  const toneValueClass =
    tone === 'success'
      ? 'text-status-success'
      : tone === 'error'
        ? 'text-status-error'
        : tone === 'warning'
          ? 'text-status-warning'
          : tone === 'info'
            ? 'text-status-info'
            : 'text-primary';

  const toneIconBg =
    tone === 'success'
      ? 'bg-status-success/10 text-status-success'
      : tone === 'error'
        ? 'bg-status-error/10 text-status-error'
        : tone === 'warning'
          ? 'bg-status-warning/10 text-status-warning'
          : tone === 'info'
            ? 'bg-status-info/10 text-status-info'
            : 'bg-surface-container-high text-on-surface-variant';

  return (
    <div
      onClick={href ? () => router.push(href) : undefined}
      role={href ? 'button' : undefined}
      tabIndex={href ? 0 : undefined}
      onKeyDown={
        href
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                router.push(href);
              }
            }
          : undefined
      }
      className={`bg-surface-container-low border-border group flex flex-col justify-between rounded-xl border p-4 transition-all ${
        href ? 'hover:border-ring/50 hover:bg-surface-container cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`flex size-7 items-center justify-center rounded-lg ${toneIconBg}`}>
            <Icon className="size-3.5" aria-hidden />
          </span>
          <p className="text-on-surface-variant text-[11px] font-semibold tracking-wider uppercase">
            {label}
          </p>
        </div>
        {note && (
          <span className="border-border bg-surface-container text-on-surface-variant shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium">
            {note}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p
          className={`font-mono text-xl font-semibold tracking-tight tabular-nums ${toneValueClass}`}
        >
          {value}
        </p>
        {changePct !== undefined && <ChangeIndicator changePct={changePct} />}
      </div>

      {href && actionLabel && (
        <div className="border-border mt-3 flex items-center justify-between border-t pt-2.5">
          <span className="text-on-surface-variant group-hover:text-on-surface text-[11px] font-medium transition-colors">
            {actionLabel}
          </span>
          <ArrowRight
            className="text-on-surface-variant group-hover:text-accent-cyan size-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </div>
      )}
    </div>
  );
}

function Card({
  title,
  icon,
  href,
  linkLabel = 'View all',
  children,
}: {
  title: string;
  icon: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-surface-container-low border-border flex flex-col overflow-hidden rounded-xl border">
      <div className="border-border bg-surface-container/60 flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
            {icon}
          </span>
          <h3 className="text-on-surface font-heading text-sm font-semibold">{title}</h3>
        </div>
        {href && (
          <Link
            href={href}
            className="text-on-surface-variant hover:text-accent-cyan inline-flex items-center gap-1 text-xs font-medium transition-colors"
          >
            <span>{linkLabel}</span>
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 p-4">{children}</div>
    </section>
  );
}

const PERIOD_LABEL: Record<DashboardPeriod, string> = {
  month: 'This Month',
  fy: 'This FY',
};

export default function DashboardPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<DashboardPeriod>('month');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDispatch, setPendingDispatch] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/dispatch-entries?status=PENDING_BILLING&isCancelled=false&limit=1')
      .then((r) => r.json())
      .then((d) => setPendingDispatch(d.pagination?.total ?? 0))
      .catch((err) => console.error('Failed to fetch pending dispatch count', err));
  }, []);

  const fetchDashboard = useCallback(async (p: DashboardPeriod, isInitial: boolean) => {
    if (!isInitial) setRefreshing(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard?period=${p}`);
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json?.error?.message ?? 'Failed to load dashboard');
      }
      setDashboard(json.data as DashboardResponse);
    } catch (err) {
      console.error('Failed to fetch dashboard', err);
      setError('Failed to load dashboard data.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchDashboard(period, dashboard === null);
  }, [period, fetchDashboard]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex h-full flex-col gap-5">
      {/* Operations Header & Controls */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-heading text-primary text-xl font-semibold tracking-tight">
            Operations Overview
          </h1>
          <p className="text-on-surface-variant mt-0.5 text-xs">
            Financial performance, dispatch pipeline, receivables, and stock alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick ERP Shortcuts */}
          <div className="hidden items-center gap-1.5 md:flex">
            <Link
              href="/dispatch-entries/new"
              className="border-border bg-surface-container-low text-on-surface hover:bg-surface-container-high inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors"
            >
              <Plus className="text-accent-cyan size-3.5" aria-hidden />
              Dispatch
            </Link>
            <Link
              href="/purchases/new"
              className="border-border bg-surface-container-low text-on-surface hover:bg-surface-container-high inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors"
            >
              <Plus className="text-accent-cyan size-3.5" aria-hidden />
              Purchase
            </Link>
          </div>

          {/* Period Segmented Switch */}
          <div className="border-border bg-surface-container-low inline-flex overflow-hidden rounded-lg border p-0.5">
            {(['month', 'fy'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  period === p
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="border-status-error/30 bg-status-error/10 text-status-error flex items-center gap-2 rounded-lg border px-4 py-3 text-sm">
          <span className="material-symbols-outlined text-[18px]">error</span>
          <p>{error}</p>
        </div>
      )}

      {dashboard === null ? (
        error ? null : (
          <DashboardSkeleton />
        )
      ) : (
        <div
          className={`flex flex-col gap-5 transition-opacity duration-200 ${
            refreshing ? 'opacity-60' : 'opacity-100'
          }`}
        >
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            <StatTile
              label="Invoiced"
              value={formatINR(dashboard.revenue.invoiced)}
              icon={Receipt}
              tone="info"
              href="/invoices"
              actionLabel="View invoices"
              changePct={dashboard.revenue.invoicedChangePct}
            />
            <StatTile
              label="Collected"
              value={formatINR(dashboard.revenue.collected)}
              icon={Wallet}
              tone="success"
              href="/payments"
              actionLabel="View payments"
              changePct={dashboard.revenue.collectedChangePct}
            />
            <StatTile
              label="Awaiting Invoicing"
              value={pendingDispatch != null ? String(pendingDispatch) : '—'}
              icon={Truck}
              tone="warning"
              href="/dispatch-entries?status=PENDING_BILLING"
              actionLabel="Open billing queue"
              note="Queue"
            />
            <StatTile
              label="Outstanding (Customers)"
              value={formatINR(dashboard.creditHealth.totalOutstanding)}
              icon={AlertTriangle}
              tone="error"
              href="/invoices?paymentStatus=UNPAID"
              actionLabel="Review unpaid invoices"
              note="As of today"
            />
            <StatTile
              label="Vendor Payables"
              value={formatINR(dashboard.vendorPayables.total)}
              icon={Building2}
              tone="error"
              href="/purchases?paymentStatus=UNPAID"
              actionLabel="Review vendor dues"
              note="As of today"
            />
            <StatTile
              label="On-Account Credit"
              value={formatINR(dashboard.onAccountCredit)}
              icon={CreditCard}
              tone="warning"
              href="/payments"
              actionLabel="Allocate unapplied credit"
              note="As of today"
            />
          </div>

          {/* Analytics Row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Sales Trend" icon="show_chart" href="/invoices" linkLabel="Invoices">
              <SalesChart data={dashboard.salesChart} period={period} />
            </Card>
            <Card
              title="Top Product Lines"
              icon="bar_chart"
              href="/product-lines"
              linkLabel="Product Lines"
            >
              <TopProductLineChart data={dashboard.topLineChart} />
            </Card>
          </div>

          {/* Receivables Aging */}
          <Card
            title="Receivables Aging"
            icon="hourglass_bottom"
            href="/invoices?paymentStatus=UNPAID"
            linkLabel="Unpaid Invoices"
          >
            <ReceivablesAging data={dashboard.receivablesAging} />
          </Card>

          {/* Operational Control Grids */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card
              title="Top Pending Vendors"
              icon="local_shipping"
              href="/vendors"
              linkLabel="All Vendors"
            >
              {dashboard.vendorPayables.topPendingVendors.length === 0 ? (
                <EmptyState icon="task_alt" message="No pending vendor payables." />
              ) : (
                <ul className="divide-border divide-y">
                  {dashboard.vendorPayables.topPendingVendors.map((v) => (
                    <li
                      key={v.vendorId}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => router.push(`/vendors/${v.vendorId}`)}
                        className="text-on-surface hover:text-accent-cyan truncate text-left text-sm font-medium transition-colors"
                      >
                        {v.vendorName}
                      </button>
                      <span className="text-status-error shrink-0 font-mono text-sm font-semibold tabular-nums">
                        {formatINR(v.amountDue)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="Low Stock Alerts"
              icon="inventory_2"
              href="/products"
              linkLabel="All Products"
            >
              <LowStockAlerts data={dashboard.lowStock} />
            </Card>

            <Card
              title="Credit Health"
              icon="credit_card"
              href="/customers"
              linkLabel="All Customers"
            >
              {dashboard.creditHealth.breachedCustomers.length === 0 ? (
                <EmptyState icon="task_alt" message="No customers over their credit limit." />
              ) : (
                <ul className="divide-border divide-y">
                  {dashboard.creditHealth.breachedCustomers.map((c) => (
                    <li
                      key={c.customerId}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => router.push(`/customers/${c.customerId}`)}
                        className="text-on-surface hover:text-accent-cyan truncate text-left text-sm font-medium transition-colors"
                      >
                        {c.customerName}
                      </button>
                      <span className="text-status-error shrink-0 font-mono text-xs font-semibold tabular-nums">
                        {formatINR(c.outstandingBalance)} / {formatINR(c.creditLimit)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Recent Activity" icon="history">
              {dashboard.recentActivity.length === 0 ? (
                <EmptyState icon="history" message="No recent activity." />
              ) : (
                <ul className="divide-border divide-y">
                  {dashboard.recentActivity.map((a) => (
                    <li
                      key={`${a.type}-${a.id}`}
                      className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${ACTIVITY_TONE[a.type]}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {ACTIVITY_ICON[a.type]}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => router.push(`${ACTIVITY_ROUTE[a.type]}/${a.id}`)}
                        className="text-on-surface hover:text-accent-cyan min-w-0 flex-1 truncate text-left text-sm font-medium transition-colors"
                      >
                        {a.label}
                      </button>
                      <div className="shrink-0 text-right">
                        <p className="text-primary font-mono text-sm font-semibold tabular-nums">
                          {formatINR(a.amount)}
                        </p>
                        <p className="text-on-surface-variant text-[11px]">
                          {formatDateTime(a.date)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
