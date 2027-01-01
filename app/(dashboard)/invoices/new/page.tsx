'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormPageSkeleton, Skeleton, TableRowsSkeleton } from '@/components/ui/Skeleton';
import { showSuccessToast, showErrorToast } from '@/lib/toast';

type DispatchEntryOption = {
  id: string;
  challanNo: string;
  date: string;
  customer: { firmName: string };
};

type DispatchEntryItem = {
  id: string;
  productId: string;
  productName: string;
  quantity: string | number;
  price: string | number;
  lineTotal: string | number;
};

type InvoicePreviewItem = {
  productId: string;
  productName: string;
  lineId: string;
  lineKind: 'INK' | 'MACHINE' | 'SPARE_PART';
  lineName: string;
  baseName: string;
  printedName: string;
  colourName: string | null;
  packSize: number | null;
  unitName: string;
  quantity: number;
  price: number;
  priceIsZero: boolean;
  taxClassMissingHsn: boolean;
};

type InvoicePreview = {
  dispatchEntryId: string;
  customerId: string;
  items: InvoicePreviewItem[];
};

function computePrintedName(item: InvoicePreviewItem, editedBaseName: string) {
  if (item.lineKind === 'INK') {
    return [
      editedBaseName,
      item.colourName,
      item.packSize != null ? `${item.packSize} ${item.unitName}` : null,
    ]
      .filter((part): part is string => part != null && part !== '')
      .join(' – ');
  }
  return editedBaseName;
}

type DispatchEntry = {
  id: string;
  challanNo: string;
  place: string;
  transport?: string | null;
  transportAmount?: string | number | null;
  date: string;
  status: 'PENDING_BILLING' | 'BILLED';
  isCancelled: boolean;
  totalAmount: string | number;
  customer: {
    id: string;
    firmName: string;
    state: string;
    gstin?: string | null;
  };
  items: DispatchEntryItem[];
  invoice?: { id: string; invoiceNo: string } | null;
};

type BillingProfileOption = {
  id: string;
  firmName: string;
  state: string;
  gstin?: string | null;
  isDefault: boolean;
  isActive: boolean;
};

const ERROR_MESSAGES: Record<string, string> = {
  DISPATCH_ENTRY_NOT_FOUND: 'This dispatch entry could not be found. It may have been removed.',
  DISPATCH_ENTRY_ALREADY_BILLED: 'This dispatch entry has already been invoiced.',
  DISPATCH_ENTRY_CANCELLED: 'This dispatch entry was cancelled and cannot be invoiced.',
  SETTINGS_NOT_CONFIGURED:
    'Company settings are not configured. Please contact your administrator.',
  PRICE_NOT_SET:
    'Price not set for one of the items — set a customer price or product base price before invoicing.',
  TAX_CLASS_MISSING_HSN:
    "One of the items' tax class has no HSN code set — fix it in Settings before invoicing.",
  DEFAULT_BILLING_PROFILE_MISSING:
    'This customer has no default billing profile configured. Please contact your administrator.',
  INVALID_BILLING_PROFILE: 'The selected billing profile does not belong to this customer.',
  BILLING_PROFILE_INACTIVE:
    'The selected billing profile is inactive. Choose an active billing profile.',
};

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

function CreateInvoiceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedId = searchParams.get('dispatchEntryId');

  const [pickerOptions, setPickerOptions] = useState<DispatchEntryOption[]>([]);
  const [pickerLoading, setPickerLoading] = useState(!preselectedId);
  const [selectedId, setSelectedId] = useState(preselectedId || '');

  const [entry, setEntry] = useState<DispatchEntry | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  // Per-product edited base name (line-name tier only — colour/pack suffix stays auto-appended).
  const [editedNames, setEditedNames] = useState<Record<string, string>>({});
  const [rememberFlags, setRememberFlags] = useState<Record<string, boolean>>({});

  const [billingProfiles, setBillingProfiles] = useState<BillingProfileOption[]>([]);
  const [selectedBillingProfileId, setSelectedBillingProfileId] = useState<string>('');

  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const hasBlockingItemIssue = (preview?.items ?? []).some(
    (item) => item.priceIsZero || item.taxClassMissingHsn
  );

  useEffect(() => {
    if (preselectedId) return;
    // Entry picker needs the full list, not a paginated page.
    fetch('/api/dispatch-entries?status=PENDING_BILLING&isCancelled=false&limit=1000')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (data.data) setPickerOptions(data.data);
      })
      .catch((error) => {
        console.error('Failed to load dispatch entries', error);
        showErrorToast(error, 'Failed to load dispatch entries');
      })
      .finally(() => setPickerLoading(false));
  }, [preselectedId]);

  useEffect(() => {
    if (!selectedId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEntry(null);
      return;
    }
    const fetchEntry = async () => {
      try {
        setEntryLoading(true);
        setEntryError(null);
        const res = await fetch(`/api/dispatch-entries/${selectedId}`);
        if (!res.ok) {
          const contentType = res.headers.get('content-type') ?? '';
          const errData = contentType.includes('application/json') ? await res.json() : null;
          setEntryError(errData?.error?.message || `Failed to load dispatch entry (${res.status})`);
          return;
        }
        const data = await res.json();
        if (!data.data) {
          setEntryError(data.error?.message || 'Failed to load dispatch entry');
          return;
        }
        setEntry(data.data);
      } catch (err) {
        console.error('Failed to load dispatch entry', err);
        setEntryError('Failed to load dispatch entry.');
        showErrorToast(err, 'Failed to load dispatch entry');
      } finally {
        setEntryLoading(false);
      }
    };
    fetchEntry();
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null);
      return;
    }
    const fetchPreview = async () => {
      try {
        setPreviewLoading(true);
        const res = await fetch(
          `/api/invoices/preview?dispatchEntryId=${encodeURIComponent(selectedId)}`
        );
        if (!res.ok) {
          console.error('Failed to load invoicing preview', res.status);
          return;
        }
        const data = await res.json();
        if (!data.data) {
          console.error('Failed to load invoicing preview', data.error);
          return;
        }
        setPreview(data.data);
        setEditedNames(
          Object.fromEntries(
            (data.data as InvoicePreview).items.map((item) => [item.productId, item.baseName])
          )
        );
      } catch (err) {
        console.error('Failed to load invoicing preview', err);
        showErrorToast(err, 'Failed to load invoicing preview');
      } finally {
        setPreviewLoading(false);
      }
    };
    fetchPreview();
  }, [selectedId]);

  useEffect(() => {
    const customerId = entry?.customer?.id;
    if (!customerId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBillingProfiles([]);
      setSelectedBillingProfileId('');
      return;
    }
    let cancelled = false;
    fetch(`/api/customers/${customerId}/billing-profiles`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load billing profiles (${res.status})`);
        }
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const active = ((data.data ?? []) as BillingProfileOption[]).filter((p) => p.isActive);
        setBillingProfiles(active);
        const def = active.find((p) => p.isDefault) ?? active[0];
        setSelectedBillingProfileId(def?.id ?? '');
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load billing profiles', err);
        showErrorToast(err, 'Failed to load billing profiles');
      });
    return () => {
      cancelled = true;
    };
  }, [entry?.customer?.id]);

  const selectedProfile = billingProfiles.find((p) => p.id === selectedBillingProfileId) ?? null;
  const showBillingProfileSelector =
    billingProfiles.length > 1 || (billingProfiles.length === 1 && !billingProfiles[0].isDefault);

  const handleGenerate = async () => {
    if (!entry) return;
    try {
      setSubmitting(true);
      setSubmitError(null);

      const items = (preview?.items ?? [])
        .filter((item) => editedNames[item.productId] !== item.baseName)
        .map((item) => ({
          productId: item.productId,
          printedNameOverride: editedNames[item.productId],
          rememberForCustomer: rememberFlags[item.productId] ?? false,
        }));

      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispatchEntryId: entry.id,
          ...(selectedBillingProfileId && { billingProfileId: selectedBillingProfileId }),
          date: new Date(invoiceDate).toISOString(),
          ...(items.length > 0 && { items }),
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        const code = result.error?.code as string | undefined;
        const message =
          (code && ERROR_MESSAGES[code]) || result.error?.message || 'Failed to generate invoice.';
        setSubmitError(message);
        showErrorToast(result, message);
        setShowConfirm(false);
        return;
      }
      showSuccessToast('Invoice generated');
      router.push(`/invoices/${result.data.id}`);
    } catch (err) {
      console.error('Failed to generate invoice', err);
      setSubmitError('An unexpected error occurred while generating the invoice.');
      showErrorToast(err, 'An unexpected error occurred while generating the invoice.');
      setShowConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Picker mode: no dispatch entry selected yet
  if (!preselectedId && !selectedId) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6 pb-12">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push('/invoices')}
            className="bg-surface-container border-border hover:bg-surface-container-high flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <h1 className="font-headline-md text-headline-md text-primary">Create Invoice</h1>
        </div>

        <div className="bg-surface-container border-outline-variant rounded-2xl border-[0.5px] p-6">
          <h2 className="font-title-md text-title-md text-primary mb-4">
            Select a Dispatch Entry to Invoice
          </h2>
          {pickerLoading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="border-border flex items-center justify-between rounded-lg border p-4"
                >
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3.5 w-48" />
                  </div>
                  <Skeleton className="size-5 rounded" />
                </div>
              ))}
            </div>
          ) : pickerOptions.length === 0 ? (
            <p className="text-on-surface-variant text-body-sm">
              No dispatch entries are pending billing right now.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {pickerOptions.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setSelectedId(opt.id)}
                  className="border-border hover:bg-surface-container-high flex items-center justify-between rounded-lg border p-4 text-left transition-colors"
                >
                  <div>
                    <p className="text-primary font-semibold">Challan #{opt.challanNo}</p>
                    <p className="text-on-surface-variant text-[13px]">
                      {opt.customer.firmName} · {formatDate(opt.date)}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-on-surface-variant">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (entryLoading) {
    return <FormPageSkeleton sections={2} fieldsPerSection={4} />;
  }

  if (entryError || !entry) {
    return (
      <div className="text-on-surface-variant flex h-full flex-col items-center justify-center gap-4 p-12">
        <span className="material-symbols-outlined text-[48px] text-red-400">error</span>
        <p className="text-body-lg text-primary font-bold">
          {entryError || 'Dispatch entry not found'}
        </p>
        <button
          onClick={() => router.push('/invoices')}
          className="bg-surface-container border-border text-primary text-body-sm hover:bg-surface-container-high rounded-lg border px-4 py-2 transition-colors"
        >
          Back to Invoices
        </button>
      </div>
    );
  }

  if (entry.status !== 'PENDING_BILLING' || entry.isCancelled) {
    return (
      <div className="text-on-surface-variant flex h-full flex-col items-center justify-center gap-4 p-12">
        <span className="material-symbols-outlined text-[48px] text-red-400">error</span>
        <p className="text-body-lg text-primary font-bold">
          {entry.isCancelled
            ? ERROR_MESSAGES.DISPATCH_ENTRY_CANCELLED
            : ERROR_MESSAGES.DISPATCH_ENTRY_ALREADY_BILLED}
        </p>
        <button
          onClick={() => router.push(`/dispatch-entries/${entry.id}`)}
          className="bg-surface-container border-border text-primary text-body-sm hover:bg-surface-container-high rounded-lg border px-4 py-2 transition-colors"
        >
          View Dispatch Entry
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-6 pb-24">
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.push(`/dispatch-entries/${entry.id}`)}
          className="bg-surface-container border-border hover:bg-surface-container-high flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline-md text-headline-md text-primary">Create Invoice</h1>
          <p className="text-on-surface-variant text-body-sm mt-0.5">
            Review the dispatch entry details before generating the invoice.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="text-body-md flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-red-400">
          <span className="material-symbols-outlined mt-0.5 text-[20px]">error</span>
          <div>
            <h5 className="font-bold">Unable to Generate Invoice</h5>
            <p className="text-body-sm mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="flex flex-col gap-6 xl:col-span-8">
          {/* Summary Card */}
          <div className="bg-surface-container border-outline-variant rounded-2xl border-[0.5px] p-6">
            <h2 className="font-title-md text-title-md text-primary mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary">local_shipping</span>
              Dispatch Summary
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <span className="font-label-caps text-label-caps text-on-surface-variant block uppercase">
                  Customer
                </span>
                <span className="text-primary text-body-lg font-semibold">
                  {entry.customer.firmName}
                </span>
              </div>
              <div>
                <span className="font-label-caps text-label-caps text-on-surface-variant block uppercase">
                  Challan No.
                </span>
                <span className="text-primary font-mono">#{entry.challanNo}</span>
              </div>
              <div>
                <span className="font-label-caps text-label-caps text-on-surface-variant block uppercase">
                  Place of Supply
                </span>
                <span className="text-primary">{entry.place}</span>
              </div>
              {entry.transportAmount != null && Number(entry.transportAmount) > 0 && (
                <div>
                  <span className="font-label-caps text-label-caps text-on-surface-variant block uppercase">
                    Transport Amount
                  </span>
                  <span className="text-primary">{formatINR(entry.transportAmount)}</span>
                </div>
              )}
              <div>
                <span className="font-label-caps text-label-caps text-on-surface-variant block uppercase">
                  GST
                </span>
                <span className="text-on-surface-variant">
                  Calculated automatically on generation
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <label className="font-label-caps text-label-caps text-on-surface-variant uppercase">
                  Invoice Date *
                </label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="bg-surface-container-low border-outline-variant text-body-md text-primary focus:border-secondary w-full rounded-xl border-[0.5px] p-3 transition-colors outline-none"
                />
              </div>
              {showBillingProfileSelector && (
                <div className="flex flex-col gap-2 md:col-span-2">
                  <label className="font-label-caps text-label-caps text-on-surface-variant uppercase">
                    Bill To (Billing Profile) *
                  </label>
                  <select
                    value={selectedBillingProfileId}
                    onChange={(e) => setSelectedBillingProfileId(e.target.value)}
                    className="bg-surface-container-low border-outline-variant text-body-md text-primary focus:border-secondary w-full rounded-xl border-[0.5px] p-3 transition-colors outline-none"
                  >
                    {billingProfiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.firmName}
                        {profile.isDefault ? ' (Default)' : ''} · {profile.state}
                        {profile.gstin ? ` · ${profile.gstin}` : ' · Unregistered'}
                      </option>
                    ))}
                  </select>
                  <p className="text-on-surface-variant text-[11px]">
                    GST is computed from the selected billing profile&apos;s state. Account balance
                    and payments remain on {entry.customer.firmName}.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Line Items */}
          <div className="bg-surface-container border-outline-variant overflow-x-auto rounded-2xl border-[0.5px] p-6">
            <h2 className="font-title-md text-title-md text-primary mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary">category</span>
              Line Items
            </h2>
            {previewLoading && !preview ? (
              <table className="w-full min-w-[700px] text-left">
                <tbody>
                  <TableRowsSkeleton rows={3} cols={5} />
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="border-outline-variant border-b-[0.5px]">
                    <th className="font-label-caps text-label-caps text-on-surface-variant px-2 pb-3 uppercase">
                      Product
                    </th>
                    <th className="font-label-caps text-label-caps text-on-surface-variant px-2 pb-3 uppercase">
                      Printed Name
                    </th>
                    <th className="font-label-caps text-label-caps text-on-surface-variant px-2 pb-3 text-right uppercase">
                      Qty
                    </th>
                    <th className="font-label-caps text-label-caps text-on-surface-variant px-2 pb-3 text-right uppercase">
                      Price
                    </th>
                    <th className="font-label-caps text-label-caps text-on-surface-variant px-2 pb-3 text-right uppercase">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(preview?.items ?? []).map((item) => {
                    const editedBaseName = editedNames[item.productId] ?? item.baseName;
                    const resolvedPrintedName = computePrintedName(item, editedBaseName);
                    const dispatchItem = entry.items.find((di) => di.productId === item.productId);
                    return (
                      <tr
                        key={item.productId}
                        className="border-outline-variant/30 border-b-[0.5px]"
                      >
                        <td className="px-2 py-3">
                          <p className="text-primary font-medium">{item.productName}</p>
                          <p className="text-on-surface-variant text-[11px]">{item.lineName}</p>
                          {item.taxClassMissingHsn && (
                            <p className="mt-1 text-[11px] text-red-400">
                              Tax class has no HSN code set — this item will block invoicing.
                            </p>
                          )}
                          {item.priceIsZero && (
                            <p className="mt-1 text-[11px] text-red-400">
                              Price not set for this customer.
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-3">
                          <input
                            type="text"
                            value={editedBaseName}
                            onChange={(e) =>
                              setEditedNames((prev) => ({
                                ...prev,
                                [item.productId]: e.target.value,
                              }))
                            }
                            className="bg-surface-container-low border-outline-variant text-body-sm text-primary focus:border-secondary w-full rounded-lg border-[0.5px] p-2 outline-none"
                          />
                          {item.lineKind === 'INK' && (
                            <p className="text-on-surface-variant mt-1 text-[11px]">
                              {resolvedPrintedName}
                            </p>
                          )}
                          <label className="text-on-surface-variant mt-1 flex items-center gap-1.5 text-[11px]">
                            <input
                              type="checkbox"
                              checked={rememberFlags[item.productId] ?? false}
                              onChange={(e) =>
                                setRememberFlags((prev) => ({
                                  ...prev,
                                  [item.productId]: e.target.checked,
                                }))
                              }
                            />
                            Remember for this customer
                          </label>
                        </td>
                        <td className="font-data-tabular px-2 py-3 text-right">
                          {item.quantity} {item.unitName}
                        </td>
                        <td className="font-data-tabular px-2 py-3 text-right">
                          {formatINR(item.price)}
                        </td>
                        <td className="font-data-tabular text-primary px-2 py-3 text-right font-semibold">
                          {dispatchItem ? formatINR(dispatchItem.lineTotal) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Totals & Actions */}
        <div className="flex flex-col gap-6 xl:col-span-4">
          <div className="bg-surface-container border-outline-variant sticky top-6 rounded-2xl border-[0.5px] p-6">
            <h2 className="font-title-md text-title-md text-primary mb-6">Totals</h2>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-title-md text-title-md text-primary">Product Total</span>
                <span className="font-display text-secondary font-data-tabular text-[24px] font-bold">
                  {formatINR(entry.totalAmount)}
                </span>
              </div>
              <p className="text-on-surface-variant text-[11px]">
                GST will be calculated automatically based on the customer&apos;s location and added
                to the invoice total.
              </p>
            </div>

            {hasBlockingItemIssue && (
              <p className="mt-4 text-[11px] text-red-400">
                One or more items have no price or no HSN code set — fix them before generating.
              </p>
            )}

            <div className="mt-8 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                disabled={hasBlockingItemIssue}
                className="bg-primary text-on-primary font-body-md flex items-center justify-center gap-2 rounded-xl py-3.5 font-bold transition-all hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="material-symbols-outlined">receipt_long</span>
                Generate Invoice
              </button>
              <button
                type="button"
                onClick={() => router.push(`/dispatch-entries/${entry.id}`)}
                className="border-outline-variant text-on-surface hover:bg-surface-container-high font-body-md rounded-xl border-[0.5px] py-3.5 font-semibold transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="border-border bg-surface-container-low flex w-full max-w-md flex-col gap-4 rounded-xl border p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-secondary text-[32px]">
                receipt_long
              </span>
              <h3 className="text-headline-sm text-primary font-bold">Generate this invoice?</h3>
            </div>
            <p className="text-body-md text-on-surface-variant">
              This will permanently invoice Challan #{entry.challanNo} for{' '}
              <strong className="text-primary">{entry.customer.firmName}</strong>. Once generated,
              the invoice cannot be edited or deleted.
            </p>
            <div className="bg-surface-container border-border flex flex-col gap-2 rounded-lg border p-3 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Invoice Date</span>
                <span className="text-primary font-semibold">
                  {formatDate(new Date(invoiceDate).toISOString())}
                </span>
              </div>
              {selectedProfile && selectedProfile.firmName !== entry.customer.firmName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">Billed To</span>
                  <span className="text-primary text-right font-semibold">
                    {selectedProfile.firmName} ({selectedProfile.state})
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Product Total</span>
                <span className="text-primary font-data-tabular font-semibold">
                  {formatINR(entry.totalAmount)}
                </span>
              </div>
            </div>
            <p className="text-on-surface-variant/80 mt-1 text-[11px]">
              GST will be added automatically -- the invoice total may be higher than the product
              total shown above.
            </p>
            <div className="mt-2 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                disabled={submitting}
                className="border-border text-on-surface text-body-sm hover:bg-surface-container-high rounded-lg border px-4 py-2 font-semibold transition-colors"
              >
                Go Back
              </button>
              <button
                onClick={handleGenerate}
                disabled={submitting}
                className="bg-primary text-on-primary text-body-sm rounded-lg px-4 py-2 font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? 'Generating...' : 'Confirm & Generate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CreateInvoicePage() {
  return (
    <Suspense fallback={<FormPageSkeleton sections={2} fieldsPerSection={4} />}>
      <CreateInvoiceContent />
    </Suspense>
  );
}
