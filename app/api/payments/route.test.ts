import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { PaymentMode, Prisma, RecordStatus } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    payment: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

import prisma from '@/lib/prisma';
import { GET } from './route';

describe('GET /api/payments — Decimal serialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns numeric JSON fields for payment amounts and summary', async () => {
    const paymentRow = {
      id: 'pay-1',
      customerId: 'cust-1',
      amount: new Prisma.Decimal('1500.75'),
      mode: PaymentMode.BANK_TRANSFER,
      reference: 'UTR123',
      status: RecordStatus.ACTIVE,
      date: new Date('2026-07-02T00:00:00.000Z'),
      createdAt: new Date('2026-07-02T00:00:00.000Z'),
      customer: { id: 'cust-1', firmName: 'Acme Print' },
      recordedBy: { id: 'u-1', username: 'admin' },
      allocations: [{ invoiceId: 'inv-1', amount: new Prisma.Decimal('1000.25') }],
    };

    vi.mocked(prisma.payment.findMany)
      .mockResolvedValueOnce([paymentRow] as never)
      .mockResolvedValueOnce([paymentRow] as never);
    vi.mocked(prisma.payment.count).mockResolvedValue(1);

    const response = await GET(new NextRequest('http://localhost/api/payments?page=1&limit=20'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    const payment = body.data[0];
    expect(typeof payment.amount).toBe('number');
    expect(payment.amount).toBe(1500.75);
    expect(typeof payment.onAccount).toBe('number');
    expect(payment.onAccount).toBe(500.5);
    expect(typeof body.summary.totalReceived).toBe('number');
    expect(body.summary.totalReceived).toBe(1500.75);
    expect(typeof body.summary.totalAllocated).toBe('number');
    expect(body.summary.totalAllocated).toBe(1000.25);
    expect(typeof body.summary.totalUnallocated).toBe('number');
    expect(body.summary.totalUnallocated).toBe(500.5);
  });
});
