import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { settingsService } from '@/services/settings.service';
import { settingsController } from './settings.controller';

vi.mock('@/lib/prisma', () => ({ default: { user: { findUnique: vi.fn() } } }));

describe('company settings authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  const request = (role: string) =>
    new NextRequest('http://localhost/api/settings', {
      method: 'PUT',
      headers: {
        cookie: `session-token=${signToken({ id: 'u1', username: 'staff', role })}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        companyName: 'Company',
        companyAddress: 'Address',
        companyState: 'Gujarat',
        companyGstin: 'GSTIN',
        financialYearStart: 4,
      }),
    });

  it('rejects non-admin writes and allows an admin', async () => {
    const update = vi.spyOn(settingsService, 'update').mockResolvedValue({} as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'staff',
      role: 'user',
      status: 'active',
    } as never);
    await expect(settingsController.update(request('admin'))).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(update).not.toHaveBeenCalled();
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'u1',
      username: 'staff',
      role: 'admin',
      status: 'active',
    } as never);
    await expect(settingsController.update(request('user'))).resolves.toBeTruthy();
    expect(update).toHaveBeenCalledTimes(1);
  });
});
