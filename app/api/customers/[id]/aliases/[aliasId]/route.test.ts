import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin', status: 'active' }) },
    customer: { findUnique: vi.fn() },
    settings: { findFirst: vi.fn() },
    customerAlias: { findUnique: vi.fn(), delete: vi.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { DELETE } from './route';

const authCookie = `session-token=${signToken({ id: 'user-1', username: 'admin', role: 'admin' })}`;

const customerId = '11111111-1111-4111-8111-111111111111';
const aliasId = '33333333-3333-4333-8333-333333333333';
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
  return { params: Promise.resolve({ id: customerId, aliasId }) };
}

function authReq(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  const headers = new Headers(init?.headers);
  headers.set('cookie', authCookie);
  return new NextRequest(url, { ...init, headers });
}

describe('DELETE /api/customers/[id]/aliases/[aliasId]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(baseCustomer as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue({ companyState: 'Gujarat' } as never);
  });

  it('returns 404 when alias belongs to another customer (cross-account IDOR protection)', async () => {
    vi.mocked(prisma.customerAlias.findUnique).mockResolvedValue({
      id: aliasId,
      customerId: '99999999-9999-4999-8999-999999999999',
      alias: 'Other',
      aliasKey: 'other',
    } as never);

    const res = await DELETE(
      authReq(`http://localhost/api/customers/${customerId}/aliases/${aliasId}`, {
        method: 'DELETE',
      }),
      params()
    );
    expect(res.status).toBe(404);
    expect(prisma.customerAlias.delete).not.toHaveBeenCalled();
  });

  it('returns 200 and deletes alias owned by the customer', async () => {
    vi.mocked(prisma.customerAlias.findUnique).mockResolvedValue({
      id: aliasId,
      customerId,
      alias: 'Acme Old',
      aliasKey: 'acme old',
    } as never);

    const res = await DELETE(
      authReq(`http://localhost/api/customers/${customerId}/aliases/${aliasId}`, {
        method: 'DELETE',
      }),
      params()
    );
    expect(res.status).toBe(200);
    expect(prisma.customerAlias.delete).toHaveBeenCalledWith({ where: { id: aliasId } });
  });
});
