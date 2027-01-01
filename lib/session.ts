import type { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyToken } from '@/lib/auth-utils';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';

export interface SessionUser {
  id: string;
  username: string;
  role: string;
}

const requestSessions = new WeakMap<NextRequest, Promise<SessionUser>>();

export async function loadSessionUser(id: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, username: true, role: true, status: true },
  });
  if (!user || user.status !== 'active') return null;
  return { id: user.id, username: user.username, role: user.role };
}

export async function requireSession(req: NextRequest): Promise<SessionUser> {
  const existing = requestSessions.get(req);
  if (existing) return existing;
  const pending = loadRequestSession(req);
  requestSessions.set(req, pending);
  return pending;
}

async function loadRequestSession(req: NextRequest): Promise<SessionUser> {
  const token = req.cookies.get('session-token')?.value;
  const user = await getSessionForToken(token);
  if (!user) {
    throw new UnauthorizedError('Unauthorized: Invalid or expired token');
  }
  return user;
}

export async function getSessionForToken(token?: string): Promise<SessionUser | null> {
  const payload = token ? verifyToken(token) : null;
  if (!payload || typeof payload.id !== 'string') {
    return null;
  }
  const user = await loadSessionUser(payload.id);
  if (!user) {
    return null;
  }
  return user;
}

export async function requireAdmin(req: NextRequest): Promise<SessionUser> {
  const user = await requireSession(req);
  if (user.role !== 'admin')
    throw new ForbiddenError('Only administrators can perform this action');
  return user;
}
