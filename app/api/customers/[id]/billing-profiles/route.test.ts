import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin', status: 'active' }) },
    customer: { findUnique: vi.fn() },
    settings: { findFirst: vi.fn() },
    billingProfile: { findMany: vi.fn(), create: vi.fn() },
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
  billingProfiles: [
    { id: 'bp-default', customerId, firmName: 'Acme Pvt Ltd', state: 'Gujarat', isDefault: true, isActive: true },
  ],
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

describe('/api/customers/[id]/billing-profiles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(baseCustomer as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue({ companyState: 'Gujarat' } as never);
  });

  it('GET returns 401 when no session cookie is provided (defense-in-depth)', async () => {
    const res = await GET(new NextRequest(`http://localhost/api/customers/${customerId}/billing-profiles`), params());
    expect(res.status).toBe(401);
  });

  it('GET returns 200 with the customer billing profiles', async () => {
    vi.mocked(prisma.billingProfile.findMany).mockResolvedValue(baseCustomer.billingProfiles as never);
    const res = await GET(authReq(`http://localhost/api/customers/${customerId}/billing-profiles`), params());
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(1);
  });

  it('GET returns 404 when customer does not exist', async () => {
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(null);
    const res = await GET(authReq(`http://localhost/api/customers/${customerId}/billing-profiles`), params());
    expect(res.status).toBe(404);
  });

  it('POST returns 400 for invalid JSON body', async () => {
    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles`, {
      method: 'POST',
      body: '{invalid',
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    expect(res.status).toBe(400);
  });

  it('POST returns 400 for invalid GSTIN', async () => {
    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles`, {
      method: 'POST',
      body: JSON.stringify({ firmName: 'Sister Co', state: 'Maharashtra', gstin: 'BADGST' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.message).toMatch(/GSTIN/i);
  });

  it('POST returns 400 when state is missing', async () => {
    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles`, {
      method: 'POST',
      body: JSON.stringify({ firmName: 'Sister Co' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    expect(res.status).toBe(400);
  });

  it('POST returns 201 and creates a non-default profile with normalized firmNameKey', async () => {
    vi.mocked(prisma.billingProfile.create).mockResolvedValue({
      id: 'bp-2',
      customerId,
      firmName: 'Sister Co',
      firmNameKey: 'sister co',
      state: 'Maharashtra',
      gstin: '27CCCCC0000C1Z5',
      isDefault: false,
      isActive: true,
    } as never);

    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles`, {
      method: 'POST',
      body: JSON.stringify({ firmName: '  Sister Co  ', state: 'Maharashtra', gstin: '27CCCCC0000C1Z5' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(prisma.billingProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerId,
          firmName: 'Sister Co',
          firmNameKey: 'sister co',
          isDefault: false,
          isActive: true,
        }),
      })
    );
  });

  it('POST maps duplicate P2002 to 409 BILLING_PROFILE_ALREADY_EXISTS', async () => {
    vi.mocked(prisma.billingProfile.create).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
      })
    );
    const req = authReq(`http://localhost/api/customers/${customerId}/billing-profiles`, {
      method: 'POST',
      body: JSON.stringify({ firmName: 'Sister Co', state: 'Maharashtra' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await POST(req, params());
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.error.code).toBe('BILLING_PROFILE_ALREADY_EXISTS');
  });
});
