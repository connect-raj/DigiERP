'use client';

import React, { useState } from 'react';
import { DetailCard } from '@/components/ui/DetailCard';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { showSuccessToast, showErrorToast } from '@/lib/toast';

export type BillingProfile = {
  id: string;
  customerId: string;
  firmName: string;
  address?: string | null;
  city?: string | null;
  state: string;
  gstin?: string | null;
  isDefault: boolean;
  isActive: boolean;
  _count?: { invoices: number };
};

interface ProfileFormState {
  firmName: string;
  address: string;
  city: string;
  state: string;
  gstin: string;
}

const EMPTY_FORM: ProfileFormState = {
  firmName: '',
  address: '',
  city: '',
  state: '',
  gstin: '',
};

interface BillingProfilesSectionProps {
  customerId: string;
  profiles: BillingProfile[];
  onChanged: () => void;
}

export function BillingProfilesSection({
  customerId,
  profiles,
  onChanged,
}: BillingProfilesSectionProps) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deactivatingProfile, setDeactivatingProfile] = useState<BillingProfile | null>(null);
  const [deletingProfile, setDeletingProfile] = useState<BillingProfile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setAdding(true);
  };

  const openEdit = (profile: BillingProfile) => {
    setAdding(false);
    setEditingId(profile.id);
    setForm({
      firmName: profile.firmName,
      address: profile.address ?? '',
      city: profile.city ?? '',
      state: profile.state,
      gstin: profile.gstin ?? '',
    });
  };

  const cancelForm = () => {
    setAdding(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const submitForm = async () => {
    if (!form.firmName.trim() || !form.state.trim()) {
      showErrorToast(null, 'Firm name and state are required.');
      return;
    }

    const payload = {
      firmName: form.firmName.trim(),
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      state: form.state.trim(),
      gstin: form.gstin.trim() ? form.gstin.trim().toUpperCase() : null,
    };

    try {
      setSaving(true);
      const url = editingId
        ? `/api/customers/${customerId}/billing-profiles/${editingId}`
        : `/api/customers/${customerId}/billing-profiles`;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to save billing profile');
        return;
      }

      showSuccessToast(editingId ? 'Billing profile updated' : 'Billing profile added');
      cancelForm();
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to save billing profile');
    } finally {
      setSaving(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivatingProfile) return;
    try {
      setBusyId(deactivatingProfile.id);
      const res = await fetch(
        `/api/customers/${customerId}/billing-profiles/${deactivatingProfile.id}/deactivate`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to deactivate billing profile');
        return;
      }
      showSuccessToast('Billing profile deactivated');
      setDeactivatingProfile(null);
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to deactivate billing profile');
    } finally {
      setBusyId(null);
    }
  };

  const reactivate = async (profile: BillingProfile) => {
    try {
      setBusyId(profile.id);
      const res = await fetch(`/api/customers/${customerId}/billing-profiles/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to reactivate billing profile');
        return;
      }
      showSuccessToast('Billing profile reactivated');
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to reactivate billing profile');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deletingProfile) return;
    try {
      setBusyId(deletingProfile.id);
      const res = await fetch(
        `/api/customers/${customerId}/billing-profiles/${deletingProfile.id}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        showErrorToast(data, data.error?.message || 'Failed to delete billing profile');
        return;
      }
      showSuccessToast('Billing profile deleted');
      setDeletingProfile(null);
      onChanged();
    } catch (err) {
      showErrorToast(err, 'Failed to delete billing profile');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DetailCard
      title="Billing Profiles"
      headerAside={
        !adding &&
        !editingId && (
          <Button variant="outline" size="sm" onClick={openAdd}>
            <span className="material-symbols-outlined text-[16px]">add</span>
            Add Profile
          </Button>
        )
      }
      contentClassName="p-0"
    >
      {(adding || editingId) && (
        <div className="border-border bg-surface-container-low border-b p-5">
          <p className="text-on-surface mb-3 text-sm font-semibold">
            {editingId ? 'Edit Billing Profile' : 'New Billing Profile'}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="text-on-surface-variant mb-1 block text-xs">Firm Name *</label>
              <input
                type="text"
                value={form.firmName}
                onChange={(e) => setForm({ ...form, firmName: e.target.value })}
                placeholder="Billing entity name"
                className="bg-surface-container-lowest border-border text-on-surface focus:border-ring w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="text-on-surface-variant mb-1 block text-xs">State *</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                placeholder="e.g. Gujarat"
                className="bg-surface-container-lowest border-border text-on-surface focus:border-ring w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="text-on-surface-variant mb-1 block text-xs">GSTIN</label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                placeholder="Optional 15-character GSTIN"
                className="bg-surface-container-lowest border-border text-on-surface focus:border-ring w-full rounded-lg border px-3 py-2 font-mono text-sm uppercase focus:outline-none"
              />
            </div>
            <div>
              <label className="text-on-surface-variant mb-1 block text-xs">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Optional city"
                className="bg-surface-container-lowest border-border text-on-surface focus:border-ring w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-on-surface-variant mb-1 block text-xs">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Optional billing address"
                className="bg-surface-container-lowest border-border text-on-surface focus:border-ring w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={cancelForm} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={submitForm} disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Profile'}
            </Button>
          </div>
        </div>
      )}

      <div className="divide-border divide-y">
        {profiles.map((profile) => {
          const invoiceCount = profile._count?.invoices ?? 0;
          const canDelete = !profile.isDefault && invoiceCount === 0;
          return (
            <div
              key={profile.id}
              className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between ${
                !profile.isActive ? 'opacity-60' : ''
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-on-surface font-semibold">{profile.firmName}</span>
                  {profile.isDefault && (
                    <span className="bg-accent-cyan/15 text-accent-cyan rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase">
                      Default
                    </span>
                  )}
                  {!profile.isActive && (
                    <span className="bg-surface-container-highest text-on-surface-variant rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase">
                      Inactive
                    </span>
                  )}
                </div>
                <p className="text-on-surface-variant text-xs">
                  {[profile.address, profile.city, profile.state].filter(Boolean).join(', ')}
                  {profile.gstin ? ` · GSTIN: ${profile.gstin}` : ' · Unregistered'}
                </p>
                {profile.isDefault && (
                  <p className="text-on-surface-variant/80 text-[11px] italic">
                    Follows the customer&apos;s details automatically. Edit the customer to update
                    it.
                  </p>
                )}
              </div>

              {!profile.isDefault && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === profile.id}
                    onClick={() => openEdit(profile)}
                  >
                    Edit
                  </Button>
                  {profile.isActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === profile.id}
                      onClick={() => setDeactivatingProfile(profile)}
                    >
                      Deactivate
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === profile.id}
                      onClick={() => reactivate(profile)}
                    >
                      Reactivate
                    </Button>
                  )}
                  {canDelete ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === profile.id}
                      onClick={() => setDeletingProfile(profile)}
                      className="text-status-error hover:text-status-error"
                    >
                      Delete
                    </Button>
                  ) : (
                    <span
                      className="text-on-surface-variant text-[11px]"
                      title="Profiles used by existing invoices cannot be deleted"
                    >
                      {invoiceCount} invoice{invoiceCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(deactivatingProfile)}
        onOpenChange={(open) => {
          if (!open) setDeactivatingProfile(null);
        }}
        title="Deactivate billing profile?"
        description={`"${deactivatingProfile?.firmName ?? ''}" will no longer be selectable on new invoices. Past invoices are unaffected.`}
        confirmLabel="Deactivate"
        loading={Boolean(deactivatingProfile && busyId === deactivatingProfile.id)}
        onConfirm={confirmDeactivate}
      />

      <ConfirmDialog
        open={Boolean(deletingProfile)}
        onOpenChange={(open) => {
          if (!open) setDeletingProfile(null);
        }}
        title="Delete billing profile?"
        description={`Permanently delete "${deletingProfile?.firmName ?? ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        loading={Boolean(deletingProfile && busyId === deletingProfile.id)}
        onConfirm={confirmDelete}
      />
    </DetailCard>
  );
}
