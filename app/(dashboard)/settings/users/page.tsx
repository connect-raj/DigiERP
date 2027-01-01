'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Pencil, KeyRound, ShieldAlert } from 'lucide-react';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill, type Status } from '@/components/ui/StatusPill';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/button';
import { TextInput, FieldLabel } from '@/components/ui/form';
import { showErrorToast, showSuccessToast } from '@/lib/toast';

type User = {
  id: string;
  username: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  createdAt: string;
};
type Mode = 'create' | 'edit' | 'reset' | null;

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error?.message ?? 'Request failed');
  return json.data;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [selected, setSelected] = useState<User | null>(null);
  const [selfId, setSelfId] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'user'>('user');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const me = await api('/api/auth/me');
      if (me.role !== 'admin') {
        setForbidden(true);
        setUsers([]);
        return;
      }
      const list = await api('/api/users');
      setUsers(list);
      setSelfId(me.id);
      setForbidden(false);
    } catch (error) {
      if (error instanceof Error && /administrator|authorized/i.test(error.message))
        setForbidden(true);
      else showErrorToast(error, 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const activeAdmins = users.filter(
    (user) => user.role === 'admin' && user.status === 'active'
  ).length;

  const open = (next: Exclude<Mode, null>, user?: User) => {
    setSelected(user ?? null);
    setUsername(user?.username ?? '');
    setRole(user?.role ?? 'user');
    setPassword('');
    setMode(next);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (mode === 'create')
        await api('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, role }),
        });
      if (mode === 'edit' && selected)
        await api(`/api/users/${selected.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role }),
        });
      if (mode === 'reset' && selected)
        await api(`/api/users/${selected.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
      showSuccessToast(
        mode === 'create'
          ? 'User created'
          : mode === 'edit'
            ? 'User updated'
            : 'Temporary password set'
      );
      setMode(null);
      setPassword('');
      await load();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setSaving(false);
    }
  };
  const toggleStatus = async () => {
    if (!confirmTarget) return;
    setSaving(true);
    try {
      await api(`/api/users/${confirmTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: confirmTarget.status === 'active' ? 'inactive' : 'active' }),
      });
      showSuccessToast(confirmTarget.status === 'active' ? 'User deactivated' : 'User reactivated');
      setConfirmTarget(null);
      await load();
    } catch (error) {
      showErrorToast(error);
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo<ColumnDef<User>[]>(
    () => [
      {
        accessorKey: 'username',
        header: 'Username',
        cell: ({ row }) => <span className="font-medium">{row.original.username}</span>,
      },
      {
        accessorKey: 'role',
        header: 'Role',
        cell: ({ row }) => <span className="capitalize">{row.original.role}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusPill status={row.original.status.toUpperCase() as Status} />,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          const self = u.id === selfId;
          const protectedLastAdmin =
            u.role === 'admin' && u.status === 'active' && activeAdmins <= 1;
          return (
            <div className="flex flex-wrap gap-1.5" onClick={(event) => event.stopPropagation()}>
              <Button
                size="sm"
                variant="outline"
                disabled={self || protectedLastAdmin}
                onClick={() => open('edit', u)}
              >
                <Pencil className="mr-1 size-3" />
                Role
              </Button>
              <Button size="sm" variant="outline" onClick={() => open('reset', u)}>
                <KeyRound className="mr-1 size-3" />
                Reset password
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={self || protectedLastAdmin}
                onClick={() => setConfirmTarget(u)}
              >
                {u.status === 'active' ? 'Deactivate' : 'Reactivate'}
              </Button>
            </div>
          );
        },
      },
    ],
    [activeAdmins, selfId]
  );

  if (forbidden)
    return (
      <div className="border-border bg-surface-container-low rounded-xl border p-8">
        <EmptyState
          icon={<ShieldAlert className="mx-auto size-8" />}
          title="Administrator access required"
          description="Only administrators can manage user accounts."
        />
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-primary text-2xl font-semibold">Users</h1>
          <p className="text-on-surface-variant mt-1 text-sm">
            Manage access, roles, and account status.
          </p>
        </div>
        <Button onClick={() => open('create')}>
          <Plus className="mr-1.5 size-4" />
          Add user
        </Button>
      </div>
      <DataTable
        columns={columns}
        data={users}
        getRowId={(user) => user.id}
        loading={loading}
        emptyState={
          <EmptyState title="No users yet" description="Create the first team account." />
        }
      />
      {mode && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMode(null);
              setPassword('');
            }
          }}
        >
          <form
            onSubmit={submit}
            className="bg-surface-container-low border-border w-full max-w-md space-y-4 rounded-xl border p-6 shadow-xl"
          >
            <h2 className="text-primary text-lg font-semibold">
              {mode === 'create'
                ? 'Add user'
                : mode === 'edit'
                  ? `Edit ${selected?.username}`
                  : `Reset ${selected?.username} password`}
            </h2>
            {mode === 'create' && (
              <>
                <div>
                  <FieldLabel htmlFor="new-username" required>
                    Username
                  </FieldLabel>
                  <TextInput
                    id="new-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    minLength={3}
                    maxLength={50}
                    pattern="[a-zA-Z0-9._-]+"
                    required
                  />
                </div>
              </>
            )}
            {(mode === 'create' || mode === 'reset') && (
              <div>
                <FieldLabel htmlFor="new-password" required>
                  {mode === 'reset' ? 'Temporary password' : 'Initial password'}
                </FieldLabel>
                <TextInput
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
                <p className="text-on-surface-variant mt-1 text-xs">
                  10 to 128 characters. It will not be shown again.
                </p>
              </div>
            )}
            {(mode === 'create' || mode === 'edit') && (
              <div>
                <FieldLabel htmlFor="user-role" required>
                  Role
                </FieldLabel>
                <select
                  id="user-role"
                  className="bg-surface-container border-border text-on-surface h-9 w-full rounded-lg border px-3 text-sm"
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'admin' | 'user')}
                >
                  <option value="user">User</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMode(null);
                  setPassword('');
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null);
        }}
        title={confirmTarget?.status === 'active' ? 'Deactivate user?' : 'Reactivate user?'}
        description={
          confirmTarget?.status === 'active'
            ? ` ${confirmTarget?.username} will no longer be able to sign in.`
            : `Allow ${confirmTarget?.username} to sign in again?`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'Deactivate' : 'Reactivate'}
        variant={confirmTarget?.status === 'active' ? 'destructive' : 'default'}
        loading={saving}
        onConfirm={toggleStatus}
      />
    </div>
  );
}
