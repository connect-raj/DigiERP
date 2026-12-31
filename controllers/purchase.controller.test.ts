import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/services/purchase.service', () => ({
  purchaseService: {
    getAll: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    cancel: vi.fn(),
    getPayments: vi.fn(),
    recordPayment: vi.fn(),
    receive: vi.fn(),
  },
}));

import { purchaseService } from '@/services/purchase.service';
import { purchaseController } from './purchase.controller';
import { BadRequestError } from '@/lib/errors';

describe('PurchaseController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid create body with BadRequestError("Invalid request body")', async () => {
    const req = new NextRequest('http://localhost/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendorId: 'not-a-uuid', items: [] }),
    });

    await expect(purchaseController.create(req)).rejects.toThrow(
      new BadRequestError('Invalid request body')
    );
    expect(purchaseService.create).not.toHaveBeenCalled();
  });

  it('rejects invalid JSON body with BadRequestError("Invalid JSON body")', async () => {
    const req = new NextRequest('http://localhost/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });

    await expect(purchaseController.create(req)).rejects.toThrow(
      new BadRequestError('Invalid JSON body')
    );
  });

  it('rejects invalid payment body with BadRequestError("Invalid request body")', async () => {
    const req = new NextRequest('http://localhost/api/purchases/p-1/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: -50, mode: 'INVALID' }),
    });

    await expect(purchaseController.recordPayment(req, 'p-1')).rejects.toThrow(
      new BadRequestError('Invalid request body')
    );
    expect(purchaseService.recordPayment).not.toHaveBeenCalled();
  });

  it('rejects invalid receive body with BadRequestError("Invalid request body")', async () => {
    const req = new NextRequest('http://localhost/api/purchases/p-1/receive', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receivedDate: 'not-a-date' }),
    });

    await expect(purchaseController.receive(req, 'p-1')).rejects.toThrow(
      new BadRequestError('Invalid request body')
    );
    expect(purchaseService.receive).not.toHaveBeenCalled();
  });

  it('rejects invalid paymentStatus query param with BadRequestError("Invalid query parameters")', async () => {
    const req = new NextRequest('http://localhost/api/purchases?paymentStatus=BOGUS');
    await expect(purchaseController.getAll(req)).rejects.toThrow(
      new BadRequestError('Invalid query parameters')
    );
    expect(purchaseService.getAll).not.toHaveBeenCalled();
  });

  it('returns paginatedResponse with summary and serialized Decimals for getAll', async () => {
    vi.mocked(purchaseService.getAll).mockResolvedValue({
      data: [
        {
          id: 'p-1',
          totalAmount: new Prisma.Decimal('1180.50'),
          totalGst: new Prisma.Decimal('180.50'),
          paidAmount: new Prisma.Decimal('200.00'),
          itemCount: 1,
        },
      ],
      total: 1,
      summary: {
        totalValue: 1180.5,
        pendingPayments: 980.5,
        activeVendors: 1,
        procurementHealth: 100,
      },
    } as never);

    const req = new NextRequest('http://localhost/api/purchases?page=1&limit=20');
    const response = await purchaseController.getAll(req);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data[0].totalAmount).toBe(1180.5);
    expect(body.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect(body.summary).toEqual({
      totalValue: 1180.5,
      pendingPayments: 980.5,
      activeVendors: 1,
      procurementHealth: 100,
    });
  });
});
