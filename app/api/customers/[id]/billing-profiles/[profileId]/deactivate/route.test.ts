import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin', status: 'active' }) },
    customer: { findUnique: vi.fn() },
    settings: { findFirst: vi.fn() },
    billingProfile: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { POST } from './route';

const authCookie = `session-token=${signToken({ id: 'user-1', username: 'admin', role: 'admin' })}`;

const customerId = '11111111-1111-4111-8111-111111111111';
const profileId = '22222222-2222-4222-8222-222222222222';
const baseCustomer = {
  id: customerId,
  firmName: 'Acme Pvt Ltd',
  state: 'Gujarat',
  creditLimit: 0,
  invoices: [],
  payments: [],
  billingProfiles: [{ id: 'bp-default', isDefault: true, state: 'Gujarat' }],
  aliases: [],
};

function params() {
  return { params: Promise.resolve({ id: customerId, profileId }) };
}

function authReq(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  const headers = new Headers(init?.headers);
  headers.set('cookie', authCookie);
  return new NextRequest(url, { ...init, headers });
}

describe('POST /api/customers/[id]/billing-profiles/[profileId]/deactivate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(baseCustomer as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue({ companyState: 'Gujarat' } as never);
  });

  it('returns 400 when attempting to deactivate the default profile', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: true,
      isActive: true,
    } as never);

    const res = await POST(
      authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}/deactivate`, {
        method: 'POST',
      }),
      params()
    );
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.code).toBe('DEFAULT_BILLING_PROFILE_IMMUTABLE');
  });

  it('returns 200 and deactivates a non-default profile', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: false,
      isActive: true,
    } as never);
    vi.mocked(prisma.billingProfile.update).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: false,
      isActive: false,
    } as never);

    const res = await POST(
      authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}/deactivate`, {
        method: 'POST',
      }),
      params()
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.isActive).toBe(false);
  });
});
