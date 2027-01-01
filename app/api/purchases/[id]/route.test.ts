import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    purchase: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    product: { findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    stockTransaction: { createMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import prisma from '@/lib/prisma';
import { GET, DELETE } from './route';

describe('/api/purchases/[id] — Decimal serialization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('serializes Decimal fields as numbers in GET /api/purchases/[id]', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      purchaseNo: 'PUR-2627-001',
      totalAmount: new Prisma.Decimal('1180.00'),
      totalGst: new Prisma.Decimal('180.00'),
      paidAmount: new Prisma.Decimal('500.00'),
      vendor: { name: 'Vendor', phone: '123', email: null, address: 'Addr' },
      items: [
        {
          id: 'item-1',
          productId: 'prod-1',
          quantity: new Prisma.Decimal('2.500'),
          unitPrice: new Prisma.Decimal('400.00'),
          cgst: new Prisma.Decimal('90.00'),
          sgst: new Prisma.Decimal('90.00'),
          igst: new Prisma.Decimal('0.00'),
          lineTotal: new Prisma.Decimal('1180.00'),
          product: {
            name: 'Ink',
            unit: { name: 'L' },
            taxClassId: null,
            taxClass: null,
            line: {
              taxClass: { name: 'Ink 18%', hsnCode: '3215', gstRate: new Prisma.Decimal('18.00') },
            },
          },
        },
      ],
      stockTxns: [
        {
          productId: 'prod-1',
          product: { name: 'Ink' },
          changeQty: new Prisma.Decimal('2.500'),
          stockBefore: new Prisma.Decimal('10.000'),
          stockAfter: new Prisma.Decimal('12.500'),
          reason: 'PURCHASE',
          createdAt: new Date('2026-07-01'),
        },
      ],
    } as never);

    const response = await GET(new NextRequest('http://localhost/api/purchases/p-1'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.data.totalAmount).toBe('number');
    expect(typeof body.data.totalGst).toBe('number');
    expect(typeof body.data.paidAmount).toBe('number');
    const item = body.data.items[0];
    expect(typeof item.quantity).toBe('number');
    expect(typeof item.unitPrice).toBe('number');
    expect(typeof item.cgst).toBe('number');
    expect(typeof item.sgst).toBe('number');
    expect(typeof item.igst).toBe('number');
    expect(typeof item.lineTotal).toBe('number');
    expect(typeof item.product.taxClass.gstRate).toBe('number');
    const txn = body.data.stockTransactions[0];
    expect(typeof txn.changeQty).toBe('number');
    expect(typeof txn.stockBefore).toBe('number');
    expect(typeof txn.stockAfter).toBe('number');
  });

  it('serializes stockReversed.qty as a number in DELETE /api/purchases/[id]', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      isCancelled: false,
      items: [{ productId: 'prod-1', quantity: new Prisma.Decimal('3.000') }],
    } as never);
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'prod-1', currentStock: new Prisma.Decimal('10.000') },
    ] as never);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.updateMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.stockTransaction.createMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.updateMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.findUniqueOrThrow).mockResolvedValue({
      currentStock: new Prisma.Decimal('7.000'),
    } as never);

    const response = await DELETE(new NextRequest('http://localhost/api/purchases/p-1'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.data.stockReversed[0].qty).toBe('number');
    expect(body.data.stockReversed[0].qty).toBe(3);
  });

  it('uses atomic conditional decrement in DELETE and rejects when stock would go negative', async () => {
    let stock = 10;
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      isCancelled: false,
      items: [
        { productId: 'prod-1', quantity: new Prisma.Decimal('4.000') },
        { productId: 'prod-1', quantity: new Prisma.Decimal('3.000') },
      ],
    } as never);
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'prod-1', currentStock: new Prisma.Decimal('10.000') },
    ] as never);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.updateMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.updateMany).mockImplementation((async (args: {
      where: { currentStock?: { gte?: number } };
      data: { currentStock: { decrement: number } };
    }) => {
      const qty = args.data.currentStock.decrement;
      if (stock < (args.where.currentStock?.gte ?? qty)) return { count: 0 };
      stock -= qty;
      return { count: 1 };
    }) as unknown as typeof prisma.product.updateMany);
    vi.mocked(prisma.product.findUniqueOrThrow).mockImplementation((async () => ({
      currentStock: new Prisma.Decimal(stock),
    })) as unknown as typeof prisma.product.findUniqueOrThrow);
    vi.mocked(prisma.stockTransaction.createMany).mockResolvedValue({ count: 2 } as never);

    const response = await DELETE(new NextRequest('http://localhost/api/purchases/p-1'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    expect(response.status).toBe(200);
    expect(prisma.product.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'prod-1', currentStock: { gte: 4 } },
      data: { currentStock: { decrement: 4 } },
    });
    expect(prisma.product.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'prod-1', currentStock: { gte: 3 } },
      data: { currentStock: { decrement: 3 } },
    });
    expect(stock).toBe(3);
    expect(prisma.stockTransaction.createMany).toHaveBeenCalledWith({
      data: [
        {
          productId: 'prod-1',
          changeQty: -4,
          stockBefore: 10,
          stockAfter: 6,
          reason: 'PURCHASE_CANCELLED',
          purchaseId: 'p-1',
        },
        {
          productId: 'prod-1',
          changeQty: -3,
          stockBefore: 6,
          stockAfter: 3,
          reason: 'PURCHASE_CANCELLED',
          purchaseId: 'p-1',
        },
      ],
    });
  });

  it('rejects DELETE with INSUFFICIENT_STOCK_FOR_CANCELLATION if conditional decrement matches 0 rows', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      isCancelled: false,
      items: [{ productId: 'prod-1', quantity: new Prisma.Decimal('5.000') }],
    } as never);
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'prod-1', currentStock: new Prisma.Decimal('10.000') },
    ] as never);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.updateMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.updateMany).mockResolvedValue({ count: 0 } as never);

    const response = await DELETE(new NextRequest('http://localhost/api/purchases/p-1'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error.message).toBe('INSUFFICIENT_STOCK_FOR_CANCELLATION');
  });

  it('rejects DELETE with PURCHASE_ALREADY_CANCELLED and skips stock writes if updateMany matches 0 rows', async () => {
    vi.mocked(prisma.purchase.findUnique).mockResolvedValue({
      id: 'p-1',
      isCancelled: false,
      items: [{ productId: 'prod-1', quantity: new Prisma.Decimal('5.000') }],
    } as never);
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'prod-1', currentStock: new Prisma.Decimal('10.000') },
    ] as never);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.updateMany).mockResolvedValue({ count: 0 } as never);

    const response = await DELETE(new NextRequest('http://localhost/api/purchases/p-1'), {
      params: Promise.resolve({ id: 'p-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.message).toBe('PURCHASE_ALREADY_CANCELLED');
    expect(prisma.purchase.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', isCancelled: false },
      data: { isCancelled: true },
    });
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
    expect(prisma.stockTransaction.createMany).not.toHaveBeenCalled();
  });
});
