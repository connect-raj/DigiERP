'use client';

import React, { useState, useEffect } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { showSuccessToast, showErrorToast } from '@/lib/toast';

type Settings = {
  companyName: string;
  companyAddress: string;
  companyState: string;
  companyGstin: string;
  companyPan: string | null;
  financialYearStart: number;
};

const EMPTY_FORM: Settings = {
  companyName: '',
  companyAddress: '',
  companyState: '',
  companyGstin: '',
  companyPan: '',
  financialYearStart: 4,
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export default function SettingsPage() {
  const [form, setForm] = useState<Settings>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((response) => response.json())
      .then((json) => setIsAdmin(json.data?.role === 'admin'))
      .catch(() => setIsAdmin(false));
    const load = async () => {
      try {
        const res = await fetch('/api/settings');
        const data = await res.json();
        if (data.data) {
          setForm({
            companyName: data.data.companyName ?? '',
            companyAddress: data.data.companyAddress ?? '',
            companyState: data.data.companyState ?? '',
            companyGstin: data.data.companyGstin ?? '',
            companyPan: data.data.companyPan ?? '',
            financialYearStart: data.data.financialYearStart ?? 4,
          });
        }
      } catch (error) {
        console.error('Failed to fetch settings', error);
        showErrorToast(error, 'Failed to load settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleChange = (field: keyof Settings, value: string | number) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          companyPan: form.companyPan?.trim() ? form.companyPan.trim() : null,
          financialYearStart: Number(form.financialYearStart),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? 'Failed to save settings');
      }
      setSuccessMessage('Company settings saved.');
      showSuccessToast('Settings saved');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Failed to save settings');
      showErrorToast(error, 'Failed to save settings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-border bg-surface-container px-3 py-2 text-[13px] text-on-surface outline-none focus:border-ring';
  const labelClass = 'mb-1.5 block text-[12px] font-medium text-on-surface-variant';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-primary text-2xl font-semibold tracking-tight">
          Company Settings
        </h1>
        <p className="text-on-surface-variant mt-1 text-[13px]">
          These details drive tax invoices, GST computation, and the financial-year document
          numbering. Keep them accurate.
        </p>
      </div>

      {loading ? (
        <div className="border-border bg-surface-container-low max-w-2xl rounded-xl border p-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-20 w-full rounded-lg" />
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ))}
          </div>
          <div className="mt-6 flex justify-end">
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="border-border bg-surface-container-low max-w-2xl rounded-xl border p-6"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelClass}>Company Name</label>
              <input
                className={inputClass}
                value={form.companyName}
                onChange={(e) => handleChange('companyName', e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Company Address</label>
              <textarea
                className={inputClass}
                rows={3}
                value={form.companyAddress}
                onChange={(e) => handleChange('companyAddress', e.target.value)}
                required
              />
            </div>
            <div>
              <label className={labelClass}>State</label>
              <input
                className={inputClass}
                value={form.companyState}
                onChange={(e) => handleChange('companyState', e.target.value)}
                required
              />
            </div>
            <div>
              <label className={labelClass}>GSTIN</label>
              <input
                className={inputClass}
                value={form.companyGstin}
                onChange={(e) => handleChange('companyGstin', e.target.value)}
                required
              />
            </div>
            <div>
              <label className={labelClass}>PAN (optional)</label>
              <input
                className={inputClass}
                value={form.companyPan ?? ''}
                onChange={(e) => handleChange('companyPan', e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass}>Financial Year Start Month</label>
              <select
                className={inputClass}
                value={form.financialYearStart}
                onChange={(e) => handleChange('financialYearStart', Number(e.target.value))}
              >
                {MONTHS.map((month, idx) => (
                  <option key={month} value={idx + 1}>
                    {month}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && <p className="text-status-error mt-4 text-[13px]">{formError}</p>}
          {successMessage && (
            <p className="text-status-success mt-4 text-[13px]">{successMessage}</p>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-primary text-on-primary hover:bg-primary/90 rounded-lg px-5 py-2 text-[13px] font-semibold transition-all disabled:opacity-50"
            >
              {isSubmitting ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}

      <div className="border-border bg-surface-container-low mt-6 max-w-2xl rounded-xl border p-6">
        <h2 className="font-display text-primary text-lg font-semibold tracking-tight">
          Inquiry Ingestion Keys
        </h2>
        <p className="text-on-surface-variant mt-1 text-[13px]">
          Per-source API keys for the public lead-intake endpoint (website form, expo microsite,
          marketplace listings).
        </p>
        <a
          href="/settings/ingestion-keys"
          className="border-border bg-surface-container text-on-surface hover:bg-surface-container-high mt-4 inline-block rounded-lg border px-5 py-2 text-[13px] font-medium transition-all"
        >
          Manage Ingestion Keys
        </a>
      </div>

      {isAdmin && (
        <div className="border-border bg-surface-container-low mt-6 max-w-2xl rounded-xl border p-6">
          <h2 className="font-display text-primary text-lg font-semibold tracking-tight">Users</h2>
          <p className="text-on-surface-variant mt-1 text-[13px]">
            Create team accounts, manage roles, and deactivate access.
          </p>
          <a
            href="/settings/users"
            className="border-border bg-surface-container text-on-surface hover:bg-surface-container-high mt-4 inline-block rounded-lg border px-5 py-2 text-[13px] font-medium transition-all"
          >
            Manage Users
          </a>
        </div>
      )}

      <div className="border-border bg-surface-container-low mt-6 max-w-2xl rounded-xl border p-6">
        <h2 className="font-display text-primary text-lg font-semibold tracking-tight">
          Public API Keys
        </h2>
        <p className="text-on-surface-variant mt-1 text-[13px]">
          Read-only API keys for the marketing website (gallery, and anything else exposed under
          /api/public/*).
        </p>
        <a
          href="/settings/public-api-keys"
          className="border-border bg-surface-container text-on-surface hover:bg-surface-container-high mt-4 inline-block rounded-lg border px-5 py-2 text-[13px] font-medium transition-all"
        >
          Manage Public API Keys
        </a>
      </div>
    </div>
  );
}
