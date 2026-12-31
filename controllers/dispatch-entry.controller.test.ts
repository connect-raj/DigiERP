import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/services/dispatch-entry.service', () => ({
  dispatchEntryService: {
    create: vi.fn(),
  },
}));

import { dispatchEntryService } from '@/services/dispatch-entry.service';
import { dispatchEntryController } from './dispatch-entry.controller';

describe('DispatchEntryController.create — warning response Decimal serialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('serializes Decimals to numbers when returning a credit-limit warning', async () => {
    const warning = {
      code: 'CREDIT_LIMIT_EXCEEDED' as const,
      message: 'This dispatch pushes the customer beyond their credit limit.',
      outstandingAfter: 12000,
      creditLimit: 10000,
    };

    vi.mocked(dispatchEntryService.create).mockResolvedValue({
      dispatchEntry: {
        id: 'de-1',
        challanNo: 'CH-001',
        totalAmount: new Prisma.Decimal('2500.50'),
        transportAmount: new Prisma.Decimal('150.00'),
        items: [
          {
            quantity: new Prisma.Decimal('2.500'),
            price: new Prisma.Decimal('1000.20'),
            lineTotal: new Prisma.Decimal('2500.50'),
          },
        ],
      },
      warning,
    } as never);

    const req = new NextRequest('http://localhost/api/dispatch-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challanNo: 'CH-001',
        customerId: '11111111-1111-4111-8111-111111111111',
        place: 'Ahmedabad',
        date: '2026-07-01T00:00:00.000Z',
        items: [{ productId: '22222222-2222-4222-8222-222222222222', quantity: 2.5 }],
      }),
    });

    const response = await dispatchEntryController.create(req);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.warning).toEqual(warning);
    expect(typeof body.data.totalAmount).toBe('number');
    expect(body.data.totalAmount).toBe(2500.5);
    expect(typeof body.data.transportAmount).toBe('number');
    expect(body.data.transportAmount).toBe(150);
    expect(typeof body.data.items[0].quantity).toBe('number');
    expect(body.data.items[0].quantity).toBe(2.5);
    expect(typeof body.data.items[0].price).toBe('number');
    expect(body.data.items[0].price).toBe(1000.2);
    expect(typeof body.data.items[0].lineTotal).toBe('number');
    expect(body.data.items[0].lineTotal).toBe(2500.5);
  });
});
