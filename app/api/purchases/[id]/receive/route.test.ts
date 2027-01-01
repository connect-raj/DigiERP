import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    purchase: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

import prisma from '@/lib/prisma';
import { PATCH } from './route';

describe('/api/purchases/[id]/receive — Decimal serialization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('serializes Decimal fields as numbers in PATCH', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      isCancelled: false,
    } as never);
    vi.mocked(prisma.purchase.update).mockResolvedValue({
      id: 'p-1',
      totalAmount: new Prisma.Decimal('1180.00'),
      totalGst: new Prisma.Decimal('180.00'),
      paidAmount: new Prisma.Decimal('200.00'),
      receivedDate: new Date('2026-07-05'),
    } as never);

    const req = new NextRequest('http://localhost/api/purchases/p-1/receive', {
      method: 'PATCH',
      body: JSON.stringify({ receivedDate: new Date('2026-07-05').toISOString() }),
      headers: { 'Content-Type': 'application/json' },
    });

    const response = await PATCH(req, { params: Promise.resolve({ id: 'p-1' }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.data.totalAmount).toBe('number');
    expect(typeof body.data.totalGst).toBe('number');
    expect(typeof body.data.paidAmount).toBe('number');
  });
});
