'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import Pagination from '@/components/ui/Pagination';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/Combobox';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListToolbar, FilterSelect, type ActiveFilterChip } from '@/components/ui/ListToolbar';
import { TableCardSkeleton } from '@/components/ui/Skeleton';
import { StatusPill, type Status } from '@/components/ui/StatusPill';
import { showErrorToast } from '@/lib/toast';

type InvoiceCustomer = { id: string; firmName: string };

type Invoice = {
  id: string;
  invoiceNo: string;
  billedToName?: string | null;
  billedToGstin?: string | null;
  date: string;
  customerId: string;
  customer: InvoiceCustomer;
  totalAmount: string | number;
  totalCgst: string | number;
  totalSgst: string | number;
  totalIgst: string | number;
  balanceDue: string | number;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
};

type Customer = { id: string; firmName: string };

const PAGE_LIMIT = 20;

function formatINR(val: string | number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number(val));
}

function formatDate(val: string) {
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function InvoicesContent() {
  const router = useRouter();
  // Seed filters from the URL so deep links (dashboard "Outstanding" tile → ?paymentStatus,
  // customer detail → ?customerId) land pre-filtered. useSearchParams is consistent across
  // SSR + client navigation, unlike reading window.location in a useState initializer (which
  // silently loses the filter on refresh/bookmark).
  const searchParams = useSearchParams();
  const customerParam = searchParams.get('customerId');
  const statusParam = searchParams.get('paymentStatus');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState(customerParam || 'All');
  const [statusFilter, setStatusFilter] = useState(statusParam || 'ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [stats, setStats] = useState({
    totalInvoiced: 0,
    outstanding: 0,
    paid: 0,
    pendingCount: 0,
  });

  // Re-seed filters when the URL query changes. Query-only navigation does not remount the
  // page, so the initializers above run only once — this keeps filters in sync with deep links.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomerFilter(customerParam || 'All');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatusFilter(statusParam || 'ALL');
  }, [customerParam, statusParam]);

  useEffect(() => {
    // Filter dropdown needs the full list, not a paginated page.
    fetch('/api/customers?limit=1000')
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setCustomers(data.data);
      })
      .catch((error) => {
        console.error('Failed to fetch customers', error);
        showErrorToast(error, 'Failed to load customers');
      });
  }, []);

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const url = new URL('/api/invoices', window.location.origin);
      if (search) url.searchParams.append('search', search);
      if (customerFilter !== 'All') url.searchParams.append('customerId', customerFilter);
      if (statusFilter !== 'ALL') url.searchParams.append('paymentStatus', statusFilter);
      if (fromDate) url.searchParams.append('from', new Date(fromDate).toISOString());
      if (toDate) url.searchParams.append('to', new Date(toDate).toISOString());
      url.searchParams.append('page', String(page));
      url.searchParams.append('limit', String(PAGE_LIMIT));

      const res = await fetch(url.toString());
      const data = await res.json();
      if (data.data) {
        setInvoices(data.data);
        setPagination({
          total: data.pagination?.total ?? 0,
          totalPages: data.pagination?.totalPages ?? 1,
        });
        setStats({
          totalInvoiced: data.summary?.totalInvoiced ?? 0,
          outstanding: data.summary?.outstanding ?? 0,
          paid: data.summary?.paid ?? 0,
          pendingCount: data.summary?.pendingCount ?? 0,
        });
      }
    } catch (error) {
      console.error('Failed to fetch invoices', error);
      showErrorToast(error, 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [search, customerFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    // eslint-disable-next-line
    fetchInvoices();
  }, [search, customerFilter, statusFilter, fromDate, toDate, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns = useMemo<ColumnDef<Invoice, unknown>[]>(
    () => [
      {
        id: 'invoiceNo',
        accessorFn: (inv) => inv.invoiceNo,
        header: 'Invoice No',
        cell: ({ row }) => (
          <span className="font-mono font-semibold">{row.original.invoiceNo}</span>
        ),
      },
      {
        id: 'date',
        accessorFn: (inv) => new Date(inv.date).getTime(),
        header: 'Date',
        cell: ({ row }) => (
          <span className="text-on-surface-variant">{formatDate(row.original.date)}</span>
        ),
      },
      {
        id: 'customer',
        accessorFn: (inv) => inv.billedToName || inv.customer.firmName,
        header: 'Customer',
        cell: ({ row }) => {
          const accountName = row.original.customer.firmName;
          const billedTo = row.original.billedToName || accountName;
          const differs = billedTo !== accountName;
          return (
            <div className="flex flex-col">
              <span className="font-medium">{billedTo}</span>
              {differs && (
                <span className="text-on-surface-variant text-xs">Account: {accountName}</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'balanceDue',
        accessorFn: (inv) => Number(inv.balanceDue),
        header: 'Balance Due',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span
            className={
              Number(row.original.balanceDue) > 0
                ? 'text-status-error font-mono font-medium'
                : 'text-on-surface-variant font-mono'
            }
          >
            {formatINR(row.original.balanceDue)}
          </span>
        ),
      },
      {
        id: 'totalAmount',
        accessorFn: (inv) => Number(inv.totalAmount),
        header: 'Total Amount',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="font-mono font-semibold">{formatINR(row.original.totalAmount)}</span>
        ),
      },
      {
        id: 'status',
        accessorFn: (inv) => inv.paymentStatus,
        header: 'Status',
        cell: ({ row }) => <StatusPill status={row.original.paymentStatus as Status} />,
      },
    ],
    []
  );

  const activeFilters: ActiveFilterChip[] = [
    ...(customerFilter !== 'All'
      ? [
          {
            key: 'customer',
            label: `Customer: ${customers.find((c) => c.id === customerFilter)?.firmName ?? 'Selected'}`,
            onClear: () => setCustomerFilter('All'),
          },
        ]
      : []),
    ...(statusFilter !== 'ALL'
      ? [{ key: 'status', label: `Status: ${statusFilter}`, onClear: () => setStatusFilter('ALL') }]
      : []),
    ...(fromDate
      ? [{ key: 'from', label: `From: ${fromDate}`, onClear: () => setFromDate('') }]
      : []),
    ...(toDate ? [{ key: 'to', label: `To: ${toDate}`, onClear: () => setToDate('') }] : []),
  ];

  return (
    <div className="flex min-h-full flex-col gap-6">
      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice no..."
        filters={
          <>
            <Combobox
              options={customers.map((c) => ({ value: c.id, label: c.firmName }))}
              value={customerFilter}
              onValueChange={setCustomerFilter}
              resetValue="All"
              resetLabel="All Customers"
              placeholder="All Customers"
              searchPlaceholder="Search customers..."
              className="w-full sm:w-[210px]"
            />
            <FilterSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
            </FilterSelect>
            <div className="bg-surface-container-low border-border flex h-9 items-center gap-2 rounded-lg border px-3">
              <span className="material-symbols-outlined text-on-surface-variant text-[18px]">
                calendar_today
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="text-on-surface w-28 border-none bg-transparent p-0 text-sm focus:ring-0 focus:outline-none"
              />
              <span className="text-on-surface-variant">–</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="text-on-surface w-28 border-none bg-transparent p-0 text-sm focus:ring-0 focus:outline-none"
              />
            </div>
          </>
        }
        actions={
          <Button onClick={() => router.push('/invoices/new')}>
            <span className="material-symbols-outlined text-[18px]">add</span>
            Create Invoice
          </Button>
        }
        activeFilters={activeFilters}
        onClearAll={() => {
          setSearch('');
          setCustomerFilter('All');
          setStatusFilter('ALL');
          setFromDate('');
          setToDate('');
        }}
      />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="bg-surface-container-low border-border rounded-xl border p-5">
          <p className="text-on-surface-variant mb-1 text-[11px] font-medium tracking-widest uppercase">
            Total Invoiced
          </p>
          <p className="text-on-surface font-mono text-xl font-semibold">
            {formatINR(stats.totalInvoiced)}
          </p>
        </div>
        <div className="bg-surface-container-low border-border rounded-xl border p-5">
          <p className="text-on-surface-variant mb-1 text-[11px] font-medium tracking-widest uppercase">
            Outstanding
          </p>
          <p className="text-status-error font-mono text-xl font-semibold">
            {formatINR(stats.outstanding)}
          </p>
        </div>
        <div className="bg-surface-container-low border-border rounded-xl border p-5">
          <p className="text-on-surface-variant mb-1 text-[11px] font-medium tracking-widest uppercase">
            Paid
          </p>
          <p className="text-status-success font-mono text-xl font-semibold">
            {formatINR(stats.paid)}
          </p>
        </div>
        <div className="bg-surface-container-low border-border rounded-xl border p-5">
          <p className="text-on-surface-variant mb-1 text-[11px] font-medium tracking-widest uppercase">
            Pending Invoices
          </p>
          <p className="text-on-surface font-mono text-xl font-semibold">{stats.pendingCount}</p>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={invoices}
        getRowId={(inv) => inv.id}
        loading={loading}
        exportConfig={{
          filename: 'invoices',
          sheetName: 'Invoices',
          columns: [
            { header: 'Invoice No', accessor: (i) => i.invoiceNo },
            { header: 'Date', accessor: (i) => formatDate(i.date) },
            { header: 'Billed To', accessor: (i) => i.billedToName || i.customer?.firmName || '' },
            { header: 'Account Customer', accessor: (i) => i.customer?.firmName ?? '' },
            { header: 'Billed GSTIN', accessor: (i) => i.billedToGstin ?? '' },
            { header: 'Total Amount', accessor: (i) => Number(i.totalAmount) },
            { header: 'Balance Due', accessor: (i) => Number(i.balanceDue) },
            { header: 'Payment Status', accessor: (i) => i.paymentStatus },
          ],
        }}
        emptyState={
          <EmptyState
            icon={<span className="material-symbols-outlined text-[40px]">receipt_long</span>}
            title="No invoices found"
            description="Create an invoice or adjust your filters to see results."
          />
        }
        renderExpanded={(invoice) => (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-on-surface-variant text-xs">CGST</dt>
                <dd className="font-mono">
                  {Number(invoice.totalCgst) > 0 ? formatINR(invoice.totalCgst) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant text-xs">SGST</dt>
                <dd className="font-mono">
                  {Number(invoice.totalSgst) > 0 ? formatINR(invoice.totalSgst) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant text-xs">IGST</dt>
                <dd className="font-mono">
                  {Number(invoice.totalIgst) > 0 ? formatINR(invoice.totalIgst) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-on-surface-variant text-xs">Balance Due</dt>
                <dd className="font-mono">{formatINR(invoice.balanceDue)}</dd>
              </div>
            </dl>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a
                  href={`/api/invoices/${invoice.id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                  PDF
                </a>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  router.push(`/invoices/${invoice.id}`);
                }}
              >
                View detail
              </Button>
            </div>
          </div>
        )}
        footer={
          !loading && (
            <Pagination
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={PAGE_LIMIT}
              onPageChange={setPage}
            />
          )
        }
      />
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<TableCardSkeleton statCount={4} rows={8} cols={7} />}>
      <InvoicesContent />
    </Suspense>
  );
}
