import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin', status: 'active' }) },
    customer: { findUnique: vi.fn() },
    settings: { findFirst: vi.fn() },
    billingProfile: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    invoice: { count: vi.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { PUT, PATCH, DELETE } from './route';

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

describe('/api/customers/[id]/billing-profiles/[profileId]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(baseCustomer as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue({ companyState: 'Gujarat' } as never);
  });

  it('PUT returns 400 DEFAULT_BILLING_PROFILE_IMMUTABLE when editing the default profile', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: true,
      isActive: true,
    } as never);

    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}`, {
      method: 'PUT',
      body: JSON.stringify({ firmName: 'Tampered' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await PUT(req, params());
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.code).toBe('DEFAULT_BILLING_PROFILE_IMMUTABLE');
  });

  it('PATCH returns 404 when profile belongs to another customer (cross-account IDOR protection)', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId: '99999999-9999-4999-8999-999999999999',
      isDefault: false,
      isActive: true,
    } as never);

    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}`, {
      method: 'PATCH',
      body: JSON.stringify({ state: 'Delhi' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await PATCH(req, params());
    expect(res.status).toBe(404);
    expect(prisma.billingProfile.update).not.toHaveBeenCalled();
  });

  it('DELETE returns 409 BILLING_PROFILE_IN_USE when referenced by invoices', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: false,
      isActive: true,
    } as never);
    vi.mocked(prisma.invoice.count).mockResolvedValue(3);

    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}`, {
      method: 'DELETE',
    });
    const res = await DELETE(req, params());
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.error.code).toBe('BILLING_PROFILE_IN_USE');
    expect(prisma.billingProfile.delete).not.toHaveBeenCalled();
  });

  it('DELETE returns 200 for an unused non-default profile', async () => {
    vi.mocked(prisma.billingProfile.findUnique).mockResolvedValue({
      id: profileId,
      customerId,
      isDefault: false,
      isActive: true,
    } as never);
    vi.mocked(prisma.invoice.count).mockResolvedValue(0);

    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles/${profileId}`, {
      method: 'DELETE',
    });
    const res = await DELETE(req, params());
    expect(res.status).toBe(200);
    expect(prisma.billingProfile.delete).toHaveBeenCalledWith({ where: { id: profileId } });
  });
});
