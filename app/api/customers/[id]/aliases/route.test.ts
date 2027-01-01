import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin', status: 'active' }) },
    customer: { findUnique: vi.fn(), findMany: vi.fn() },
    settings: { findFirst: vi.fn() },
    customerAlias: { findMany: vi.fn(), create: vi.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { signToken } from '@/lib/auth-utils';
import { GET, POST } from './route';

const authCookie = `session-token=${signToken({ id: 'user-1', username: 'admin', role: 'admin' })}`;

const customerId = '11111111-1111-4111-8111-111111111111';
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
  return { params: Promise.resolve({ id: customerId }) };
}

function authReq(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  const headers = new Headers(init?.headers);
  headers.set('cookie', authCookie);
  return new NextRequest(url, { ...init, headers });
}

describe('/api/customers/[id]/aliases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(baseCustomer as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue({ companyState: 'Gujarat' } as never);
  });

  it('GET returns 401 when no session cookie is provided (defense-in-depth)', async () => {
    const res = await GET(new NextRequest(`http://localhost/api/customers/${customerId}/aliases`), params());
    expect(res.status).toBe(401);
  });

  it('GET returns 200 with customer aliases', async () => {
    vi.mocked(prisma.customerAlias.findMany).mockResolvedValue([
      { id: 'al-1', customerId, alias: 'Acme Old', aliasKey: 'acme old' },
    ] as never);
    const res = await GET(authReq(`http://localhost/api/customers/${customerId}/aliases`), params());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(1);
  });

  it('POST returns 400 when alias is blank', async () => {
    const req = authReq(`http://localhost/api/customers/${customerId}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ alias: '   ' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    expect(res.status).toBe(400);
  });

  it('POST returns 409 ALIAS_ALREADY_EXISTS when alias matches an existing customer firm name', async () => {
    vi.mocked(prisma.customer.findMany).mockResolvedValue([
      { id: 'other', firmName: 'Global  Prints' },
    ] as never);
    const req = authReq(`http://localhost/api/customers/${customerId}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ alias: 'ｇｌｏｂａｌ prints' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.error.code).toBe('ALIAS_ALREADY_EXISTS');
  });

  it('POST returns 409 ALIAS_ALREADY_EXISTS on concurrent duplicate P2002', async () => {
    vi.mocked(prisma.customer.findMany).mockResolvedValue([
      { id: customerId, firmName: 'Acme Pvt Ltd' },
    ] as never);
    vi.mocked(prisma.customerAlias.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
      })
    );
    const req = authReq(`http://localhost/api/customers/${customerId}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ alias: 'Taken Alias' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.error.code).toBe('ALIAS_ALREADY_EXISTS');
  });

  it('POST returns 201 and creates alias when valid and unique', async () => {
    vi.mocked(prisma.customer.findMany).mockResolvedValue([
      { id: customerId, firmName: 'Acme Pvt Ltd' },
    ] as never);
    vi.mocked(prisma.customerAlias.create).mockResolvedValue({
      id: 'al-2',
      customerId,
      alias: 'Acme Group',
      aliasKey: 'acme group',
    } as never);

    const req = authReq(`http://localhost/api/customers/${customerId}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ alias: 'Acme Group' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.data.aliasKey).toBe('acme group');
  });
});
