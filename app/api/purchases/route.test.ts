import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/session', () => ({ requireSession: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }), requireAdmin: vi.fn().mockResolvedValue({ id: 'user-1', username: 'admin', role: 'admin' }) }));

vi.mock('@/lib/prisma', () => ({
  default: {
    vendor: { findUnique: vi.fn() },
    settings: { findFirst: vi.fn() },
    product: { findMany: vi.fn(), update: vi.fn() },
    purchase: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() },
    stockTransaction: { createMany: vi.fn() },
    $executeRaw: vi.fn().mockResolvedValue(0),
    $transaction: vi.fn(),
  },
}));

import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { GET, POST } from './route';

const vendorId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';

const vendor = {
  id: vendorId,
  name: 'Test Vendor',
  state: 'Gujarat',
};

const settings = {
  id: 1,
  companyState: 'Gujarat',
  financialYearStart: 4,
};

function buildRequest(body: unknown) {
  return new NextRequest('http://localhost/api/purchases', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

const requestBody = {
  vendorId,
  vendorInvoiceNo: 'INV-1',
  date: new Date('2026-07-01').toISOString(),
  items: [{ productId, quantity: 5, unitPrice: 100 }],
};

describe('POST /api/purchases — null-HSN block', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.mocked(prisma.vendor.findUnique).mockResolvedValue(vendor as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue(settings as never);
  });

  it('responds 400 with TAX_CLASS_MISSING_HSN when the product tax class has no HSN code', async () => {
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      {
        id: productId,
        name: 'Wiper Blade',
        currentStock: 0,
        taxClassId: null,
        taxClass: null,
        line: { taxClass: { name: 'Spares', hsnCode: null, gstRate: 18 } },
      },
    ] as never);

    const response = await POST(buildRequest(requestBody));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('TAX_CLASS_MISSING_HSN');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('proceeds to create the purchase when the effective tax class has an HSN code', async () => {
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      {
        id: productId,
        name: 'Wiper Blade',
        currentStock: 0,
        taxClassId: null,
        taxClass: null,
        line: { taxClass: { name: 'Spares', hsnCode: '8443', gstRate: 18 } },
      },
    ] as never);
    vi.mocked(prisma.purchase.findMany).mockResolvedValue([]);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.create).mockResolvedValue({ id: 'purchase-1' } as never);
    vi.mocked(prisma.stockTransaction.createMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.update).mockResolvedValue({} as never);

    const response = await POST(buildRequest(requestBody));

    expect(response.status).toBe(201);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prisma.purchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          purchaseNo: 'PUR-2627-001',
        }),
      })
    );
  });
});

describe('/api/purchases — Decimal serialization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.mocked(prisma.vendor.findUnique).mockResolvedValue(vendor as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue(settings as never);
  });

  it('serializes Decimal fields as numbers in GET /api/purchases', async () => {
    vi.mocked(prisma.purchase.findMany)
      .mockResolvedValueOnce([
        {
          id: 'p-1',
          purchaseNo: 'PUR-2627-001',
          vendorId,
          vendorInvoiceNo: 'V-1',
          date: new Date('2026-07-01'),
          totalAmount: new Prisma.Decimal('1180.50'),
          totalGst: new Prisma.Decimal('180.50'),
          paidAmount: new Prisma.Decimal('200.00'),
          vendor: { id: vendorId, name: 'Test Vendor' },
          _count: { items: 1 },
        },
      ] as never)
      .mockResolvedValueOnce([
        {
          totalAmount: new Prisma.Decimal('1180.50'),
          paidAmount: new Prisma.Decimal('200.00'),
          vendorId,
          expectedDeliveryDate: null,
          receivedDate: null,
        },
      ] as never);
    vi.mocked(prisma.purchase.count).mockResolvedValue(1);

    const response = await GET(new NextRequest('http://localhost/api/purchases'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.data[0].totalAmount).toBe('number');
    expect(typeof body.data[0].totalGst).toBe('number');
    expect(typeof body.data[0].paidAmount).toBe('number');
    expect(body.data[0].totalAmount).toBe(1180.5);
    expect(body.data[0].totalGst).toBe(180.5);
    expect(body.data[0].paidAmount).toBe(200);
  });

  it('serializes Decimal fields as numbers in POST /api/purchases', async () => {
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      {
        id: productId,
        name: 'Wiper Blade',
        currentStock: new Prisma.Decimal('10.000'),
        taxClassId: null,
        taxClass: null,
        line: { taxClass: { name: 'Spares', hsnCode: '8443', gstRate: new Prisma.Decimal('18') } },
      },
    ] as never);
    vi.mocked(prisma.purchase.findMany).mockResolvedValue([]);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.create).mockResolvedValue({
      id: 'purchase-1',
      purchaseNo: 'PUR-2627-001',
      totalAmount: new Prisma.Decimal('590.00'),
      totalGst: new Prisma.Decimal('90.00'),
      paidAmount: new Prisma.Decimal('0.00'),
      items: [
        {
          id: 'item-1',
          productId,
          quantity: new Prisma.Decimal('5.000'),
          unitPrice: new Prisma.Decimal('100.00'),
          cgst: new Prisma.Decimal('45.00'),
          sgst: new Prisma.Decimal('45.00'),
          igst: new Prisma.Decimal('0.00'),
          lineTotal: new Prisma.Decimal('590.00'),
        },
      ],
      vendor,
    } as never);
    vi.mocked(prisma.stockTransaction.createMany).mockResolvedValue({ count: 1 } as never);
    vi.mocked(prisma.product.update).mockResolvedValue({
      currentStock: new Prisma.Decimal('15.000'),
    } as never);

    const response = await POST(buildRequest(requestBody));
    const body = await response.json();

    expect(response.status).toBe(201);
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
  });
});

describe('POST /api/purchases — atomic stock increment', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.mocked(prisma.vendor.findUnique).mockResolvedValue(vendor as never);
    vi.mocked(prisma.settings.findFirst).mockResolvedValue(settings as never);
  });

  it('uses atomic increment sequentially for two lines of the same product with cumulative stockBefore/After', async () => {
    let stock = 10;
    vi.mocked(prisma.product.findMany).mockResolvedValue([
      {
        id: productId,
        name: 'Wiper Blade',
        currentStock: new Prisma.Decimal('10.000'),
        taxClassId: null,
        taxClass: null,
        line: { taxClass: { name: 'Spares', hsnCode: '8443', gstRate: new Prisma.Decimal('18') } },
      },
    ] as never);
    vi.mocked(prisma.purchase.findMany).mockResolvedValue([]);
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: typeof prisma) => unknown) =>
      fn(prisma)) as unknown as typeof prisma.$transaction);
    vi.mocked(prisma.purchase.create).mockResolvedValue({
      id: 'purchase-1',
      totalAmount: new Prisma.Decimal('1000'),
      totalGst: new Prisma.Decimal('180'),
      paidAmount: new Prisma.Decimal('0'),
      items: [],
      vendor,
    } as never);
    vi.mocked(prisma.product.update).mockImplementation((async (args: {
      data: { currentStock?: { increment?: number } | number };
    }) => {
      if (typeof args.data.currentStock === 'object' && args.data.currentStock.increment) {
        stock += args.data.currentStock.increment;
      } else if (typeof args.data.currentStock === 'number') {
        stock = args.data.currentStock;
      }
      return { currentStock: new Prisma.Decimal(stock) };
    }) as unknown as typeof prisma.product.update);
    vi.mocked(prisma.stockTransaction.createMany).mockResolvedValue({ count: 2 } as never);

    const response = await POST(
      buildRequest({
        vendorId,
        vendorInvoiceNo: 'INV-DUP',
        date: new Date('2026-07-01').toISOString(),
        items: [
          { productId, quantity: 3, unitPrice: 100 },
          { productId, quantity: 5, unitPrice: 120 },
        ],
      })
    );

    expect(response.status).toBe(201);
    expect(prisma.product.update).toHaveBeenCalledTimes(2);
    expect(prisma.product.update).toHaveBeenNthCalledWith(1, {
      where: { id: productId },
      data: { currentStock: { increment: 3 } },
      select: { currentStock: true },
    });
    expect(prisma.product.update).toHaveBeenNthCalledWith(2, {
      where: { id: productId },
      data: { currentStock: { increment: 5 } },
      select: { currentStock: true },
    });
    expect(stock).toBe(18);
    expect(prisma.stockTransaction.createMany).toHaveBeenCalledWith({
      data: [
        {
          productId,
          changeQty: 3,
          stockBefore: 10,
          stockAfter: 13,
          reason: 'PURCHASE',
          purchaseId: 'purchase-1',
        },
        {
          productId,
          changeQty: 5,
          stockBefore: 13,
          stockAfter: 18,
          reason: 'PURCHASE',
          purchaseId: 'purchase-1',
        },
      ],
    });
  });
});
