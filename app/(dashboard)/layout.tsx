import { ReactNode } from 'react';
import { cookies } from 'next/headers';
import DashboardShell, { type SessionUser } from '@/components/DashboardShell';
import { verifyToken } from '@/lib/auth-utils';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  let user: SessionUser | null = null;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('session-token')?.value;
    const payload = token ? verifyToken(token) : null;
    if (payload && typeof payload.username === 'string') {
      user = {
        username: payload.username,
        role: typeof payload.role === 'string' ? payload.role : 'STAFF',
      };
    }
  } catch {
    user = null;
  }

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
