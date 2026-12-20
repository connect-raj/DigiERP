'use client';

import React, { useState, useEffect } from 'react';
import { TableRowsSkeleton } from '@/components/ui/Skeleton';
import { showSuccessToast, showErrorToast } from '@/lib/toast';

const SOURCES = ['WEBSITE', 'EXPO', 'INDIAMART', 'TRADEINDIA', 'MANUAL'] as const;

type ApiKey = {
  id: string;
  label: string;
  source: (typeof SOURCES)[number];
  active: boolean;
  createdAt: string;
};

export default function IngestionKeysPage() {
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState('');
  const [source, setSource] = useState<(typeof SOURCES)[number]>('WEBSITE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchApiKeys = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/ingestion-api-keys');
      const data = await res.json();
      if (data.data) setApiKeys(data.data);
    } catch (error) {
      console.error('Failed to fetch ingestion API keys', error);
      showErrorToast(error, 'Failed to load ingestion keys');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchApiKeys();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/ingestion-api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, source }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error?.message ?? 'Failed to create key');
        showErrorToast(data, 'Failed to create key');
        return;
      }
      setNewRawKey(data.data.rawKey);
      setLabel('');
      showSuccessToast('Ingestion key created');
      fetchApiKeys();
    } catch (error) {
      console.error('Failed to create ingestion API key', error);
      setFormError('An unexpected error occurred.');
      showErrorToast(error, 'Failed to create ingestion key');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (apiKey: ApiKey) => {
    try {
      setTogglingId(apiKey.id);
      const res = await fetch(`/api/ingestion-api-keys/${apiKey.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !apiKey.active }),
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, 'Failed to update ingestion key');
        return;
      }
      showSuccessToast(apiKey.active ? 'Ingestion key revoked' : 'Ingestion key reactivated');
      fetchApiKeys();
    } catch (error) {
      console.error('Failed to update ingestion API key', error);
      showErrorToast(error, 'Failed to update ingestion key');
    } finally {
      setTogglingId(null);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-border bg-surface-container px-3 py-2 text-[13px] text-on-surface outline-none focus:border-ring';
  const labelClass = 'mb-1.5 block text-[12px] font-medium text-on-surface-variant';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-primary text-2xl font-semibold tracking-tight">
          Inquiry Ingestion Keys
        </h1>
        <p className="text-on-surface-variant mt-1 text-[13px]">
          Each key is scoped to one source. The source is derived from the key on every submission —
          it is never trusted from the request body. Revoke a key here if it&apos;s compromised; the
          raw key is shown only once, at creation.
        </p>
      </div>

      {newRawKey && (
        <div className="border-status-warning/40 bg-status-warning/10 mb-6 max-w-2xl rounded-xl border p-5">
          <p className="text-status-warning text-[13px] font-medium">
            Copy this key now — it will not be shown again.
          </p>
          <code className="bg-surface-container text-on-surface border-border mt-2 block rounded-lg border p-3 font-mono text-[13px] break-all">
            {newRawKey}
          </code>
          <button
            className="text-status-warning mt-3 text-[12px] underline"
            onClick={() => setNewRawKey(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="border-border bg-surface-container-low mb-6 max-w-2xl rounded-xl border p-6"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Label</label>
            <input
              className={inputClass}
              placeholder="e.g. digi-tech.in contact form"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Source</label>
            <select
              className={inputClass}
              value={source}
              onChange={(e) => setSource(e.target.value as typeof source)}
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        {formError && <p className="text-status-error mt-4 text-[13px]">{formError}</p>}
        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-primary text-on-primary hover:bg-primary/90 rounded-lg px-5 py-2 text-[13px] font-semibold transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Generating…' : 'Generate Key'}
          </button>
        </div>
      </form>

      <div className="border-border bg-surface-container-low max-w-2xl overflow-hidden rounded-xl border">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-border bg-surface-container-high border-b">
              <th className="text-on-surface-variant px-5 py-3 text-[11px] font-semibold tracking-wider uppercase">
                Label
              </th>
              <th className="text-on-surface-variant px-5 py-3 text-[11px] font-semibold tracking-wider uppercase">
                Source
              </th>
              <th className="text-on-surface-variant px-5 py-3 text-[11px] font-semibold tracking-wider uppercase">
                Status
              </th>
              <th className="text-on-surface-variant px-5 py-3 text-right text-[11px] font-semibold tracking-wider uppercase">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {loading ? (
              <TableRowsSkeleton rows={4} cols={4} />
            ) : apiKeys.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="text-on-surface-variant px-5 py-8 text-center text-[13px]"
                >
                  No ingestion keys yet.
                </td>
              </tr>
            ) : (
              apiKeys.map((apiKey) => (
                <tr key={apiKey.id}>
                  <td className="px-5 py-3 text-[13px] font-medium">{apiKey.label}</td>
                  <td className="text-on-surface-variant px-5 py-3 text-[13px]">{apiKey.source}</td>
                  <td className="px-5 py-3 text-[13px]">
                    {apiKey.active ? (
                      <span className="text-status-success font-medium">Active</span>
                    ) : (
                      <span className="text-status-error font-medium">Revoked</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => handleToggleActive(apiKey)}
                      disabled={togglingId === apiKey.id}
                      className="text-on-surface-variant hover:text-primary text-[12px] underline disabled:opacity-50"
                    >
                      {togglingId === apiKey.id
                        ? 'Working…'
                        : apiKey.active
                          ? 'Revoke'
                          : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
