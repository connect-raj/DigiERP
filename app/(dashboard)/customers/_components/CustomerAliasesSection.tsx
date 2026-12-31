'use client';

import React, { useState } from 'react';
import { DetailCard } from '@/components/ui/DetailCard';
import { Button } from '@/components/ui/button';
import { showSuccessToast, showErrorToast } from '@/lib/toast';

export type CustomerAlias = {
  id: string;
  customerId: string;
  alias: string;
  aliasKey: string;
  createdAt: string;
};

interface CustomerAliasesSectionProps {
  customerId: string;
  aliases: CustomerAlias[];
  onChanged: () => void;
}

export function CustomerAliasesSection({
  customerId,
  aliases,
  onChanged,
}: CustomerAliasesSectionProps) {
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) {
      showErrorToast(null, 'Enter an alias to add.');
      return;
    }

    try {
      setSaving(true);
      const res = await fetch(`/api/customers/${customerId}/aliases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alias: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to add alias');
        return;
      }
      setInput('');
      showSuccessToast('Alias added');
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to add alias');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (alias: CustomerAlias) => {
    try {
      setRemovingId(alias.id);
      const res = await fetch(`/api/customers/${customerId}/aliases/${alias.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to remove alias');
        return;
      }
      showSuccessToast('Alias removed');
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to remove alias');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <DetailCard title="Aliases">
      <div className="space-y-4">
        <p className="text-on-surface-variant text-xs">
          Alternate names that match this customer in search. Each alias is globally unique and
          cannot match any customer&apos;s firm name.
        </p>

        <div className="flex flex-wrap gap-2">
          {aliases.length === 0 ? (
            <span className="text-on-surface-variant text-xs italic">No aliases added yet.</span>
          ) : (
            aliases.map((a) => (
              <span
                key={a.id}
                className="border-border bg-surface-container-high text-on-surface inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
              >
                {a.alias}
                <button
                  type="button"
                  aria-label={`Remove alias ${a.alias}`}
                  disabled={removingId === a.id}
                  onClick={() => handleRemove(a)}
                  className="text-on-surface-variant hover:text-status-error transition-colors disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              </span>
            ))
          )}
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Add alternate search name..."
            className="bg-surface-container-lowest border-border text-on-surface focus:border-ring flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none"
          />
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? 'Adding…' : 'Add'}
          </Button>
        </form>
      </div>
    </DetailCard>
  );
}
