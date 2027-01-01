import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymentStatus, Prisma } from '@prisma/client';
import { purchaseRepository } from './purchase.repository';
import prisma from '@/lib/prisma';

vi.mock('@/lib/prisma', () => ({
  default: {
    purchase: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    vendor: {
      findUnique: vi.fn(),
    },
    product: {
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    stockTransaction: {
      createMany: vi.fn(),
    },
    vendorPayment: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

describe('PurchaseRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findAll', () => {
    it('queries paginated purchases, total count, and summary rows with the same where filter', async () => {
      const where: Prisma.PurchaseWhereInput = {
        vendorId: 'v-1',
        paymentStatus: PaymentStatus.UNPAID,
        isCancelled: false,
        date: { gte: new Date('2026-04-01'), lte: new Date('2027-03-31') },
      };
      const purchases = [{ id: 'p-1', vendor: { id: 'v-1', name: 'Acme' }, _count: { items: 2 } }];
      const statsRows = [
        {
          totalAmount: new Prisma.Decimal('1000'),
          paidAmount: new Prisma.Decimal('200'),
          vendorId: 'v-1',
          expectedDeliveryDate: null,
          receivedDate: null,
        },
      ];

      vi.mocked(prisma.purchase.findMany)
        .mockResolvedValueOnce(purchases as never)
        .mockResolvedValueOnce(statsRows as never);
      vi.mocked(prisma.purchase.count).mockResolvedValue(1);

      const result = await purchaseRepository.findAll({ where, skip: 20, take: 20 });

      expect(prisma.purchase.findMany).toHaveBeenNthCalledWith(1, {
        where,
        include: {
          vendor: { select: { id: true, name: true } },
          _count: { select: { items: true } },
        },
        orderBy: { date: 'desc' },
        skip: 20,
        take: 20,
      });
      expect(prisma.purchase.count).toHaveBeenCalledWith({ where });
      expect(prisma.purchase.findMany).toHaveBeenNthCalledWith(2, {
        where,
        select: {
          totalAmount: true,
          paidAmount: true,
          vendorId: true,
          expectedDeliveryDate: true,
          receivedDate: true,
        },
      });
      expect(result).toEqual({ purchases, total: 1, statsRows });
    });
  });

  describe('findById / findByIdWithItems / findByIdWithDetails', () => {
    it('findById uses the provided transaction client when passed', async () => {
      const tx = { purchase: { findUnique: vi.fn().mockResolvedValue({ id: 'p-1' }) } };
      const result = await purchaseRepository.findById(
        'p-1',
        tx as unknown as Prisma.TransactionClient
      );
      expect(tx.purchase.findUnique).toHaveBeenCalledWith({ where: { id: 'p-1' } });
      expect(prisma.purchase.findUnique).not.toHaveBeenCalled();
      expect(result).toEqual({ id: 'p-1' });
    });

    it('findByIdWithItems includes items', async () => {
      vi.mocked(prisma.purchase.findUnique).mockResolvedValue({ id: 'p-1', items: [] } as never);
      await purchaseRepository.findByIdWithItems('p-1');
      expect(prisma.purchase.findUnique).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        include: { items: true },
      });
    });

    it('findByIdWithDetails includes vendor, items with product tax class, and stockTxns', async () => {
      vi.mocked(prisma.purchase.findUnique).mockResolvedValue({ id: 'p-1' } as never);
      await purchaseRepository.findByIdWithDetails('p-1');
      expect(prisma.purchase.findUnique).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        include: {
          vendor: { select: { id: true, name: true, phone: true, email: true, address: true } },
          items: {
            include: {
              product: {
                select: {
                  name: true,
                  unit: true,
                  taxClassId: true,
                  taxClass: true,
                  line: { select: { taxClass: true } },
                },
              },
            },
          },
          stockTxns: {
            include: {
              product: { select: { name: true } },
            },
          },
        },
      });
    });
  });

  describe('transaction helpers', () => {
    it('markCancelled uses conditional updateMany with isCancelled: false', async () => {
      const tx = { purchase: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } };
      const result = await purchaseRepository.markCancelled(
        tx as unknown as Prisma.TransactionClient,
        'p-1'
      );
      expect(tx.purchase.updateMany).toHaveBeenCalledWith({
        where: { id: 'p-1', isCancelled: false },
        data: { isCancelled: true },
      });
      expect(result).toEqual({ count: 1 });
    });

    it('incrementProductStock performs atomic increment', async () => {
      const tx = {
        product: { update: vi.fn().mockResolvedValue({ currentStock: new Prisma.Decimal('15') }) },
      };
      await purchaseRepository.incrementProductStock(
        tx as unknown as Prisma.TransactionClient,
        'prod-1',
        5
      );
      expect(tx.product.update).toHaveBeenCalledWith({
        where: { id: 'prod-1' },
        data: { currentStock: { increment: 5 } },
        select: { currentStock: true },
      });
    });

    it('decrementProductStockIfAvailable uses gte guard', async () => {
      const tx = { product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } };
      await purchaseRepository.decrementProductStockIfAvailable(
        tx as unknown as Prisma.TransactionClient,
        'prod-1',
        4
      );
      expect(tx.product.updateMany).toHaveBeenCalledWith({
        where: { id: 'prod-1', currentStock: { gte: 4 } },
        data: { currentStock: { decrement: 4 } },
      });
    });

    it('findPaymentsByPurchaseId orders by date desc and includes recordedBy', async () => {
      vi.mocked(prisma.vendorPayment.findMany).mockResolvedValue([]);
      await purchaseRepository.findPaymentsByPurchaseId('p-1');
      expect(prisma.vendorPayment.findMany).toHaveBeenCalledWith({
        where: { purchaseId: 'p-1' },
        include: { recordedBy: { select: { id: true, username: true } } },
        orderBy: { date: 'desc' },
      });
    });

    it('markReceived updates receivedDate', async () => {
      const date = new Date('2026-07-05T00:00:00.000Z');
      vi.mocked(prisma.purchase.update).mockResolvedValue({ id: 'p-1', receivedDate: date } as never);
      await purchaseRepository.markReceived('p-1', date);
      expect(prisma.purchase.update).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        data: { receivedDate: date },
      });
    });
  });
});
