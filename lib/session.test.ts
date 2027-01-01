import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { requireSession } from './session';
import { asyncHandler } from './asyncHandler';
import { NextResponse } from 'next/server';

vi.mock('@/lib/prisma', () => ({ default: { user: { findUnique: vi.fn() } } }));

describe('requireSession', () => {
  beforeEach(() => vi.resetAllMocks());
  const request = () =>
    new NextRequest('http://localhost/api/test', {
      headers: {
        cookie: `session-token=${signToken({ id: 'u1', username: 'oldname', role: 'admin' })}`,
      },
    });

  it('rejects a deleted user', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    await expect(requireSession(request())).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects an inactive user', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'admin',
      role: 'admin',
      status: 'inactive',
    } as never);
    await expect(requireSession(request())).rejects.toMatchObject({ statusCode: 401 });
  });

  it('returns 401 for the next protected API request after deactivation', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'admin',
      role: 'admin',
      status: 'inactive',
    } as never);
    const handler = asyncHandler(async () => NextResponse.json({ success: true }));
    const response = await handler(request());
    expect(response.status).toBe(401);
  });

  it('uses the fresh database username and role after token issuance', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'renamed',
      role: 'user',
      status: 'active',
    } as never);
    await expect(requireSession(request())).resolves.toEqual({
      id: 'u1',
      username: 'renamed',
      role: 'user',
    });
  });
});
