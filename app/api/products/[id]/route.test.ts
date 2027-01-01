import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma, ProductKind } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    product: {
      findUnique: vi.fn(),
    },
  },
}));

import prisma from '@/lib/prisma';
import { GET } from './route';

describe('GET /api/products/[id] — Decimal serialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns numeric JSON fields for price, packSize, stock, gstRate, and stockTxns', async () => {
    vi.mocked(prisma.product.findUnique).mockResolvedValue({
      id: 'prod-1',
      name: 'UV Ink Cyan – 1 L',
      lineId: 'line-1',
      unitId: 'unit-1',
      packSize: new Prisma.Decimal('1.000'),
      colourId: 'col-1',
      taxClassId: 'tax-1',
      basePrice: new Prisma.Decimal('1234.50'),
      currentStock: new Prisma.Decimal('25.375'),
      lowerStockLimit: new Prisma.Decimal('5.000'),
      isActive: true,
      createdAt: new Date('2026-07-01T00:00:00.000Z'),
      updatedAt: new Date('2026-07-01T00:00:00.000Z'),
      unit: { id: 'unit-1', name: 'L' },
      colour: { id: 'col-1', name: 'Cyan' },
      taxClass: {
        id: 'tax-1',
        name: 'Ink 18%',
        hsnCode: '3215',
        gstRate: new Prisma.Decimal('18.00'),
      },
      line: {
        id: 'line-1',
        name: 'UV Ink',
        kind: ProductKind.INK,
        taxClass: {
          id: 'tax-1',
          name: 'Ink 18%',
          hsnCode: '3215',
          gstRate: new Prisma.Decimal('18.00'),
        },
      },
      vendorProducts: [],
      stockTxns: [
        {
          id: 'txn-1',
          changeQty: new Prisma.Decimal('10.125'),
          stockBefore: new Prisma.Decimal('15.250'),
          stockAfter: new Prisma.Decimal('25.375'),
          reason: 'PURCHASE',
          createdAt: new Date('2026-07-01T00:00:00.000Z'),
        },
      ],
    } as never);

    const response = await GET(new NextRequest('http://localhost/api/products/prod-1'), {
      params: Promise.resolve({ id: 'prod-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(typeof body.data.packSize).toBe('number');
    expect(body.data.packSize).toBe(1);
    expect(typeof body.data.basePrice).toBe('number');
    expect(body.data.basePrice).toBe(1234.5);
    expect(typeof body.data.currentStock).toBe('number');
    expect(body.data.currentStock).toBe(25.375);
    expect(typeof body.data.lowerStockLimit).toBe('number');
    expect(body.data.lowerStockLimit).toBe(5);
    expect(typeof body.data.taxClass.gstRate).toBe('number');
    expect(body.data.taxClass.gstRate).toBe(18);
    expect(typeof body.data.line.taxClass.gstRate).toBe('number');
    expect(body.data.line.taxClass.gstRate).toBe(18);
    const txn = body.data.stockTxns[0];
    expect(typeof txn.changeQty).toBe('number');
    expect(txn.changeQty).toBe(10.125);
    expect(typeof txn.stockBefore).toBe('number');
    expect(txn.stockBefore).toBe(15.25);
    expect(typeof txn.stockAfter).toBe('number');
    expect(txn.stockAfter).toBe(25.375);
  });
});
