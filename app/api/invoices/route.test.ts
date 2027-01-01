import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma, RecordStatus } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    invoice: {
      findMany: vi.fn(),
    },
  },
}));

import prisma from '@/lib/prisma';
import { GET } from './route';

describe('GET /api/invoices — Decimal serialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns numeric JSON fields for invoice amounts and summary', async () => {
    const invoiceRow = {
      id: 'inv-1',
      invoiceNo: 'INV-2627-001',
      date: new Date('2026-07-01T00:00:00.000Z'),
      customerId: 'cust-1',
      status: RecordStatus.ACTIVE,
      totalAmount: new Prisma.Decimal('1180.50'),
      totalCgst: new Prisma.Decimal('90.00'),
      totalSgst: new Prisma.Decimal('90.00'),
      totalIgst: new Prisma.Decimal('0.00'),
      customer: { id: 'cust-1', firmName: 'Acme Print' },
      dispatchEntry: { id: 'de-1', challanNo: 'CH-001' },
      paymentAllocations: [
        { amount: new Prisma.Decimal('500.00'), payment: { status: RecordStatus.ACTIVE } },
      ],
    };

    vi.mocked(prisma.invoice.findMany)
      .mockResolvedValueOnce([invoiceRow] as never)
      .mockResolvedValueOnce([invoiceRow] as never);

    const response = await GET(new NextRequest('http://localhost/api/invoices?page=1&limit=20'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    const inv = body.data[0];
    expect(typeof inv.totalAmount).toBe('number');
    expect(inv.totalAmount).toBe(1180.5);
    expect(typeof inv.totalCgst).toBe('number');
    expect(inv.totalCgst).toBe(90);
    expect(typeof inv.totalSgst).toBe('number');
    expect(inv.totalSgst).toBe(90);
    expect(typeof inv.totalIgst).toBe('number');
    expect(inv.totalIgst).toBe(0);
    expect(typeof inv.balanceDue).toBe('number');
    expect(inv.balanceDue).toBe(680.5);
    expect(typeof body.summary.totalInvoiced).toBe('number');
    expect(typeof body.summary.outstanding).toBe('number');
    expect(typeof body.summary.paid).toBe('number');
  });
});
