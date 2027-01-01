import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymentStatus, Prisma } from '@prisma/client';
import { purchaseService } from './purchase.service';
import { purchaseRepository } from '@/repositories/purchase.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { generatePurchaseNo } from '@/lib/purchase-no';
import { BadRequestError, NotFoundError } from '@/lib/errors';

vi.mock('@/repositories/purchase.repository', () => ({
  purchaseRepository: {
    transaction: vi.fn(),
    findAll: vi.fn(),
    findById: vi.fn(),
    findByIdWithItems: vi.fn(),
    findByIdWithDetails: vi.fn(),
    findVendorById: vi.fn(),
    findProductsByIdsWithTaxClass: vi.fn(),
    findProductsByIds: vi.fn(),
    create: vi.fn(),
    incrementProductStock: vi.fn(),
    markCancelled: vi.fn(),
    decrementProductStockIfAvailable: vi.fn(),
    findProductStockOrThrow: vi.fn(),
    createStockTransactions: vi.fn(),
    findPaymentsByPurchaseId: vi.fn(),
    createVendorPayment: vi.fn(),
    updatePaymentStatus: vi.fn(),
    markReceived: vi.fn(),
  },
}));

vi.mock('@/repositories/settings.repository', () => ({
  settingsRepository: {
    find: vi.fn(),
  },
}));

vi.mock('@/lib/purchase-no', () => ({
  generatePurchaseNo: vi.fn(),
}));

const vendorId = '11111111-1111-4111-8111-111111111111';
const productId = '22222222-2222-4222-8222-222222222222';
const mockTx = { __tx: true } as unknown as Prisma.TransactionClient;

const settings = {
  id: 1,
  companyState: 'Gujarat',
  financialYearStart: 4,
};

const baseProduct = {
  id: productId,
  name: 'Wiper Blade',
  currentStock: new Prisma.Decimal('10'),
  taxClassId: null,
  taxClass: null,
  line: { taxClass: { name: 'Spares', hsnCode: '8443', gstRate: new Prisma.Decimal('18') } },
};

describe('PurchaseService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(settingsRepository.find).mockResolvedValue(settings as never);
    vi.mocked(purchaseRepository.transaction).mockImplementation(async (fn) => fn(mockTx));
    vi.mocked(generatePurchaseNo).mockResolvedValue('PUR-2627-001');
  });

  describe('getAll', () => {
    it('builds filters, adds itemCount, and computes summary stats', async () => {
      vi.mocked(purchaseRepository.findAll).mockResolvedValue({
        purchases: [
          {
            id: 'p-1',
            totalAmount: new Prisma.Decimal('1000'),
            totalGst: new Prisma.Decimal('180'),
            paidAmount: new Prisma.Decimal('200'),
            vendor: { id: vendorId, name: 'Test Vendor' },
            _count: { items: 2 },
          },
        ],
        total: 1,
        statsRows: [
          {
            totalAmount: new Prisma.Decimal('1000'),
            paidAmount: new Prisma.Decimal('200'),
            vendorId: 'v-1',
            expectedDeliveryDate: new Date('2026-07-10'),
            receivedDate: new Date('2026-07-09'),
          },
          {
            totalAmount: new Prisma.Decimal('500'),
            paidAmount: new Prisma.Decimal('500'),
            vendorId: 'v-2',
            expectedDeliveryDate: new Date('2026-07-10'),
            receivedDate: new Date('2026-07-12'),
          },
        ],
      } as never);

      const result = await purchaseService.getAll({
        vendorId,
        paymentStatus: PaymentStatus.PARTIAL,
        isCancelled: 'false',
        from: '2026-04-01T00:00:00.000Z',
        to: '2027-03-31T00:00:00.000Z',
        search: 'PUR',
        skip: 0,
        take: 20,
      });

      expect(purchaseRepository.findAll).toHaveBeenCalledWith({
        where: {
          vendorId,
          paymentStatus: PaymentStatus.PARTIAL,
          isCancelled: false,
          date: {
            gte: new Date('2026-04-01T00:00:00.000Z'),
            lte: new Date('2027-03-31T00:00:00.000Z'),
          },
          OR: [
            { purchaseNo: { contains: 'PUR', mode: 'insensitive' } },
            { vendorInvoiceNo: { contains: 'PUR', mode: 'insensitive' } },
          ],
        },
        skip: 0,
        take: 20,
      });
      expect(result.data[0].itemCount).toBe(2);
      expect(result.summary).toEqual({
        totalValue: 1500,
        pendingPayments: 800,
        activeVendors: 2,
        procurementHealth: 50,
      });
    });

    it('returns null procurementHealth when no purchases have expectedDeliveryDate', async () => {
      vi.mocked(purchaseRepository.findAll).mockResolvedValue({
        purchases: [],
        total: 0,
        statsRows: [
          {
            totalAmount: new Prisma.Decimal('1000'),
            paidAmount: new Prisma.Decimal('0'),
            vendorId: 'v-1',
            expectedDeliveryDate: null,
            receivedDate: null,
          },
        ],
      } as never);

      const result = await purchaseService.getAll({ skip: 0, take: 20 });

      expect(result.summary).toEqual({
        totalValue: 1000,
        pendingPayments: 1000,
        activeVendors: 1,
        procurementHealth: null,
      });
    });
  });

  describe('create', () => {
    const input = {
      vendorId,
      vendorInvoiceNo: 'INV-1',
      date: '2026-07-01T00:00:00.000Z',
      items: [{ productId, quantity: 5, unitPrice: 100 }],
    };

    it('splits GST into CGST and SGST for intra-state vendor and numbers inside tx', async () => {
      vi.mocked(purchaseRepository.findVendorById).mockResolvedValue({
        id: vendorId,
        state: 'Gujarat',
      } as never);
      vi.mocked(purchaseRepository.findProductsByIdsWithTaxClass).mockResolvedValue([
        baseProduct,
      ] as never);
      vi.mocked(purchaseRepository.create).mockResolvedValue({ id: 'p-1' } as never);
      vi.mocked(purchaseRepository.incrementProductStock).mockResolvedValue({
        currentStock: new Prisma.Decimal('15'),
      } as never);

      await purchaseService.create(input);

      expect(generatePurchaseNo).toHaveBeenCalledWith(mockTx, new Date(input.date), 4);
      expect(purchaseRepository.create).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          purchaseNo: 'PUR-2627-001',
          totalGst: 90,
          totalAmount: 590,
          items: [
            {
              productId,
              quantity: 5,
              unitPrice: 100,
              cgst: 45,
              sgst: 45,
              igst: 0,
              lineTotal: 590,
            },
          ],
        })
      );
    });

    it('applies IGST for inter-state vendor', async () => {
      vi.mocked(purchaseRepository.findVendorById).mockResolvedValue({
        id: vendorId,
        state: 'Maharashtra',
      } as never);
      vi.mocked(purchaseRepository.findProductsByIdsWithTaxClass).mockResolvedValue([
        baseProduct,
      ] as never);
      vi.mocked(purchaseRepository.create).mockResolvedValue({ id: 'p-1' } as never);
      vi.mocked(purchaseRepository.incrementProductStock).mockResolvedValue({
        currentStock: new Prisma.Decimal('15'),
      } as never);

      await purchaseService.create(input);

      expect(purchaseRepository.create).toHaveBeenCalledWith(
        mockTx,
        expect.objectContaining({
          totalGst: 90,
          totalAmount: 590,
          items: [
            {
              productId,
              quantity: 5,
              unitPrice: 100,
              cgst: 0,
              sgst: 0,
              igst: 90,
              lineTotal: 590,
            },
          ],
        })
      );
    });

    it('handles same product on multiple lines with cumulative stockBefore/After', async () => {
      let stock = 10;
      vi.mocked(purchaseRepository.findVendorById).mockResolvedValue({
        id: vendorId,
        state: 'Gujarat',
      } as never);
      vi.mocked(purchaseRepository.findProductsByIdsWithTaxClass).mockResolvedValue([
        baseProduct,
      ] as never);
      vi.mocked(purchaseRepository.create).mockResolvedValue({ id: 'p-dup' } as never);
      vi.mocked(purchaseRepository.incrementProductStock).mockImplementation(
        async (_tx, _id, qty) => {
          stock += qty;
          return { currentStock: new Prisma.Decimal(stock) };
        }
      );

      await purchaseService.create({
        ...input,
        items: [
          { productId, quantity: 3, unitPrice: 100 },
          { productId, quantity: 5, unitPrice: 120 },
        ],
      });

      expect(purchaseRepository.createStockTransactions).toHaveBeenCalledWith(mockTx, [
        {
          productId,
          changeQty: 3,
          stockBefore: 10,
          stockAfter: 13,
          reason: 'PURCHASE',
          purchaseId: 'p-dup',
        },
        {
          productId,
          changeQty: 5,
          stockBefore: 13,
          stockAfter: 18,
          reason: 'PURCHASE',
          purchaseId: 'p-dup',
        },
      ]);
    });

    it('throws SETTINGS_NOT_CONFIGURED when settings row is missing', async () => {
      vi.mocked(purchaseRepository.findVendorById).mockResolvedValue({
        id: vendorId,
        state: 'Gujarat',
      } as never);
      vi.mocked(settingsRepository.find).mockResolvedValue(null);

      await expect(purchaseService.create(input)).rejects.toThrow(
        expect.objectContaining({ code: 'SETTINGS_NOT_CONFIGURED' })
      );
    });

    it('throws NotFoundError when vendor is missing', async () => {
      vi.mocked(purchaseRepository.findVendorById).mockResolvedValue(null);
      await expect(purchaseService.create(input)).rejects.toThrow(NotFoundError);
    });
  });

  describe('cancel', () => {
    it('throws PURCHASE_ALREADY_CANCELLED if already cancelled without entering tx', async () => {
      vi.mocked(purchaseRepository.findByIdWithItems).mockResolvedValue({
        id: 'p-1',
        isCancelled: true,
        items: [],
      } as never);

      await expect(purchaseService.cancel('p-1')).rejects.toThrow('PURCHASE_ALREADY_CANCELLED');
      expect(purchaseRepository.transaction).not.toHaveBeenCalled();
    });

    it('throws PURCHASE_ALREADY_CANCELLED and skips stock writes if conditional guard returns 0', async () => {
      vi.mocked(purchaseRepository.findByIdWithItems).mockResolvedValue({
        id: 'p-1',
        isCancelled: false,
        items: [{ productId, quantity: new Prisma.Decimal('4') }],
      } as never);
      vi.mocked(purchaseRepository.findProductsByIds).mockResolvedValue([
        { id: productId, currentStock: new Prisma.Decimal('10') },
      ] as never);
      vi.mocked(purchaseRepository.markCancelled).mockResolvedValue({ count: 0 } as never);

      await expect(purchaseService.cancel('p-1')).rejects.toThrow('PURCHASE_ALREADY_CANCELLED');
      expect(purchaseRepository.decrementProductStockIfAvailable).not.toHaveBeenCalled();
      expect(purchaseRepository.createStockTransactions).not.toHaveBeenCalled();
    });

    it('throws INSUFFICIENT_STOCK_FOR_CANCELLATION if decrement guard returns 0', async () => {
      vi.mocked(purchaseRepository.findByIdWithItems).mockResolvedValue({
        id: 'p-1',
        isCancelled: false,
        items: [{ productId, quantity: new Prisma.Decimal('5') }],
      } as never);
      vi.mocked(purchaseRepository.findProductsByIds).mockResolvedValue([
        { id: productId, currentStock: new Prisma.Decimal('10') },
      ] as never);
      vi.mocked(purchaseRepository.markCancelled).mockResolvedValue({ count: 1 } as never);
      vi.mocked(purchaseRepository.decrementProductStockIfAvailable).mockResolvedValue({
        count: 0,
      } as never);

      await expect(purchaseService.cancel('p-1')).rejects.toThrow(
        'INSUFFICIENT_STOCK_FOR_CANCELLATION'
      );
    });
  });

  describe('recordPayment', () => {
    it('transitions UNPAID -> PARTIAL -> PAID', async () => {
      vi.mocked(purchaseRepository.findById)
        .mockResolvedValueOnce({ id: 'p-1', vendorId, isCancelled: false } as never)
        .mockResolvedValueOnce({
          id: 'p-1',
          paidAmount: new Prisma.Decimal('0'),
          totalAmount: new Prisma.Decimal('1000'),
        } as never);
      vi.mocked(purchaseRepository.createVendorPayment).mockResolvedValue({ id: 'vp-1' } as never);
      vi.mocked(purchaseRepository.updatePaymentStatus).mockResolvedValue({
        paidAmount: new Prisma.Decimal('400'),
        paymentStatus: PaymentStatus.PARTIAL,
      } as never);

      await purchaseService.recordPayment('p-1', {
        amount: 400,
        mode: 'UPI',
        date: '2026-07-02T00:00:00.000Z',
      });
      expect(purchaseRepository.updatePaymentStatus).toHaveBeenCalledWith(
        mockTx,
        'p-1',
        400,
        PaymentStatus.PARTIAL
      );

      vi.mocked(purchaseRepository.findById)
        .mockResolvedValueOnce({ id: 'p-1', vendorId, isCancelled: false } as never)
        .mockResolvedValueOnce({
          id: 'p-1',
          paidAmount: new Prisma.Decimal('400'),
          totalAmount: new Prisma.Decimal('1000'),
        } as never);

      await purchaseService.recordPayment('p-1', {
        amount: 600,
        mode: 'UPI',
        date: '2026-07-03T00:00:00.000Z',
      });
      expect(purchaseRepository.updatePaymentStatus).toHaveBeenLastCalledWith(
        mockTx,
        'p-1',
        1000,
        PaymentStatus.PAID
      );
    });

    it('rejects overpayment with PAYMENT_EXCEEDS_TOTAL', async () => {
      vi.mocked(purchaseRepository.findById)
        .mockResolvedValueOnce({ id: 'p-1', vendorId, isCancelled: false } as never)
        .mockResolvedValueOnce({
          id: 'p-1',
          paidAmount: new Prisma.Decimal('600'),
          totalAmount: new Prisma.Decimal('1000'),
        } as never);

      await expect(
        purchaseService.recordPayment('p-1', {
          amount: 500,
          mode: 'CASH',
          date: '2026-07-03T00:00:00.000Z',
        })
      ).rejects.toThrow('PAYMENT_EXCEEDS_TOTAL');
    });
  });

  describe('receive', () => {
    it('throws BadRequestError when attempting to receive a cancelled purchase', async () => {
      vi.mocked(purchaseRepository.findById).mockResolvedValue({
        id: 'p-1',
        isCancelled: true,
      } as never);

      await expect(
        purchaseService.receive('p-1', { receivedDate: '2026-07-05T00:00:00.000Z' })
      ).rejects.toThrow(BadRequestError);
      expect(purchaseRepository.markReceived).not.toHaveBeenCalled();
    });

    it('updates receivedDate for an active purchase', async () => {
      vi.mocked(purchaseRepository.findById).mockResolvedValue({
        id: 'p-1',
        isCancelled: false,
      } as never);
      vi.mocked(purchaseRepository.markReceived).mockResolvedValue({ id: 'p-1' } as never);

      await purchaseService.receive('p-1', { receivedDate: '2026-07-05T00:00:00.000Z' });
      expect(purchaseRepository.markReceived).toHaveBeenCalledWith(
        'p-1',
        new Date('2026-07-05T00:00:00.000Z')
      );
    });
  });
});
