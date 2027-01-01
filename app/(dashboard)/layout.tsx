import { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import DashboardShell, { type SessionUser } from '@/components/DashboardShell';
import { getSessionForToken } from '@/lib/session';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  let user: SessionUser | null = null;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('session-token')?.value;
    user = await getSessionForToken(token);
  } catch {
    user = null;
  }

  if (!user) redirect('/api/auth/session-expired');

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
