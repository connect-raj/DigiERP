'use client';

import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldLabel, TextInput } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/Skeleton';
import { showErrorToast, showSuccessToast } from '@/lib/toast';

export default function AccountPage() {
  const [userId, setUserId] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((j) => {
        setUserId(j.data?.id ?? '');
        setUsername(j.data?.username ?? '');
      })
      .catch((error) => showErrorToast(error, 'Failed to load account'))
      .finally(() => setLoading(false));
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!userId) {
      showErrorToast('Could not determine your account');
      return;
    }
    if (newPassword !== confirmPassword) {
      showErrorToast('New passwords do not match');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, password: newPassword }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error?.message ?? 'Could not change password');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showSuccessToast('Password changed');
    } catch (error) {
      showErrorToast(error, 'Could not change password');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="font-display text-primary text-2xl font-semibold">My Account</h1>
        {loading ? (
          <Skeleton className="mt-2 h-4 w-40" />
        ) : (
          <p className="text-on-surface-variant mt-1 text-sm">Signed in as {username}.</p>
        )}
      </div>
      <form
        onSubmit={submit}
        className="border-border bg-surface-container-low space-y-4 rounded-xl border p-6"
      >
        <h2 className="text-primary flex items-center gap-2 font-semibold">
          <KeyRound className="size-4" />
          Change password
        </h2>
        <div>
          <FieldLabel htmlFor="current-password" required>
            Current password
          </FieldLabel>
          <TextInput
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="new-password" required>
            New password
          </FieldLabel>
          <TextInput
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="confirm-password" required>
            Confirm new password
          </FieldLabel>
          <TextInput
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving || loading}>
            {saving ? 'Saving…' : 'Change password'}
          </Button>
        </div>
      </form>
    </div>
  );
}
