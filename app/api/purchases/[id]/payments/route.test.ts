import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    purchase: { findUnique: vi.fn(), update: vi.fn() },
    vendorPayment: { findMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import prisma from '@/lib/prisma';
import { GET, POST } from './route';

describe('/api/purchases/[id]/payments — Decimal serialization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('serializes payment.amount as a number in GET', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({ id: 'p-1' } as never);
    vi.mocked(prisma.vendorPayment.findMany).mockResolvedValue([
      {
        id: 'vp-1',
        amount: new Prisma.Decimal('500.25'),
        mode: 'UPI',
        date: new Date('2026-07-02'),
        reference: 'REF-1',
        recordedBy: { id: 'u-1', username: 'admin' },
      },
    ] as never);

    const response = await GET(new NextRequest('http://localhost/api/purchases/p-1/payments'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.data[0].amount).toBe('number');
    expect(body.data[0].amount).toBe(500.25);
  });

  it('serializes payment.amount and purchase.paidAmount as numbers in POST', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      vendorId: 'v-1',
      isCancelled: false,
      paidAmount: new Prisma.Decimal('100.00'),
      totalAmount: new Prisma.Decimal('1000.00'),
    } as never);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.vendorPayment.create).mockResolvedValue({
      id: 'vp-1',
      amount: new Prisma.Decimal('400.00'),
      mode: 'UPI',
    } as never);
    vi.mocked(prisma.purchase.update).mockResolvedValue({
      paidAmount: new Prisma.Decimal('500.00'),
      paymentStatus: 'PARTIAL',
    } as never);

    const req = new NextRequest('http://localhost/api/purchases/p-1/payments', {
      method: 'POST',
      body: JSON.stringify({
        amount: 400,
        mode: 'UPI',
        date: new Date('2026-07-02').toISOString(),
      }),
      headers: { 'Content-Type': 'application/json' },
    });

    const response = await POST(req, { params: Promise.resolve({ id: 'p-1' }) });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(typeof body.data.payment.amount).toBe('number');
    expect(typeof body.data.purchase.paidAmount).toBe('number');
    expect(body.data.payment.amount).toBe(400);
    expect(body.data.purchase.paidAmount).toBe(500);
  });
});
