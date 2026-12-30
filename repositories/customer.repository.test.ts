import { describe, it, expect, vi, beforeEach } from 'vitest';
import { customerRepository } from './customer.repository';
import prisma from '@/lib/prisma';

vi.mock('@/lib/prisma', () => ({
  default: {
    customer: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    customerPrice: {
      findMany: vi.fn(),
    },
    invoice: {
      count: vi.fn(),
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
    payment: {
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
    dispatchEntry: {
      count: vi.fn(),
    },
  },
}));

describe('CustomerRepository', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe('findAll', () => {
    beforeEach(() => {
      vi.mocked(prisma.customer.count).mockResolvedValue(0);
    });

    it('uses an empty where clause when no search term is given', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([]);
      await customerRepository.findAll({});
      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          orderBy: { firmName: 'asc' },
        })
      );
    });

    it('searches across firmName, gstin, and city when a search term is given', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([]);
      await customerRepository.findAll({ search: 'acme' });
      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { firmName: { contains: 'acme', mode: 'insensitive' } },
              { gstin: { contains: 'acme', mode: 'insensitive' } },
              { city: { contains: 'acme', mode: 'insensitive' } },
            ],
          },
        })
      );
    });

    it('returns total count alongside data', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([]);
      vi.mocked(prisma.customer.count).mockResolvedValue(5);
      const result = await customerRepository.findAll({ skip: 10, take: 10 });
      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 10 })
      );
      expect(result).toEqual({ data: [], total: 5 });
    });

    it('filters by state case-insensitively with pagination count and computes pendingTotal via grouped queries', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([
        { id: 'c1', firmName: 'Alpha', state: 'Gujarat', creditLimit: 10000 },
        { id: 'c2', firmName: 'Beta', state: 'gujarat', creditLimit: 0 },
      ] as never);
      vi.mocked(prisma.customer.count).mockResolvedValue(2);
      vi.mocked(prisma.invoice.groupBy).mockResolvedValue([
        { customerId: 'c1', _sum: { totalAmount: 15000 } },
        { customerId: 'c2', _sum: { totalAmount: 3000 } },
      ] as never);
      vi.mocked(prisma.payment.groupBy).mockResolvedValue([
        { customerId: 'c1', _sum: { amount: 2000 } },
      ] as never);

      const result = await customerRepository.findAll({ state: 'Gujarat', skip: 0, take: 20 });

      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { state: { equals: 'Gujarat', mode: 'insensitive' } },
          skip: 0,
          take: 20,
        })
      );
      expect(prisma.customer.count).toHaveBeenCalledWith({
        where: { state: { equals: 'Gujarat', mode: 'insensitive' } },
      });
      expect(prisma.invoice.groupBy).toHaveBeenCalledTimes(1);
      expect(prisma.payment.groupBy).toHaveBeenCalledTimes(1);
      expect(result.total).toBe(2);
      expect(result.data).toEqual([
        { id: 'c1', firmName: 'Alpha', state: 'Gujarat', creditLimit: 10000, pendingTotal: 13000 },
        { id: 'c2', firmName: 'Beta', state: 'gujarat', creditLimit: 0, pendingTotal: 3000 },
      ]);
    });
  });

  describe('create', () => {
    it('defaults creditLimit to 0 when not provided', async () => {
      vi.mocked(prisma.customer.create).mockResolvedValue({} as never);
      await customerRepository.create({ firmName: 'Test Firm', state: 'Gujarat' });
      expect(prisma.customer.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ creditLimit: 0 }),
      });
    });

    it('passes through an explicit creditLimit', async () => {
      vi.mocked(prisma.customer.create).mockResolvedValue({} as never);
      await customerRepository.create({
        firmName: 'Test Firm',
        state: 'Gujarat',
        creditLimit: 50000,
      });
      expect(prisma.customer.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ creditLimit: 50000 }),
      });
    });
  });

  describe('update', () => {
    it('updates the customer by id', async () => {
      vi.mocked(prisma.customer.update).mockResolvedValue({} as never);
      await customerRepository.update('cust-1', { firmName: 'New Name' });
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        data: { firmName: 'New Name' },
      });
    });
  });

  describe('findAll (isActive filter)', () => {
    it('applies the isActive filter when provided', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([]);
      vi.mocked(prisma.customer.count).mockResolvedValue(0);
      await customerRepository.findAll({ isActive: true });
      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } })
      );
    });
  });

  describe('softDelete', () => {
    it('sets isActive to false', async () => {
      vi.mocked(prisma.customer.update).mockResolvedValue({} as never);
      await customerRepository.softDelete('cust-1');
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        data: { isActive: false },
      });
    });
  });

  describe('hasUnpaidInvoices', () => {
    it('returns true when an active invoice has a positive derived balance', async () => {
      vi.mocked(prisma.invoice.findMany).mockResolvedValue([
        { totalAmount: 1000, paymentAllocations: [{ amount: 400 }] },
      ] as never);
      expect(await customerRepository.hasUnpaidInvoices('cust-1')).toBe(true);
    });

    it('returns false when every active invoice is fully paid', async () => {
      vi.mocked(prisma.invoice.findMany).mockResolvedValue([
        { totalAmount: 1000, paymentAllocations: [{ amount: 1000 }] },
      ] as never);
      expect(await customerRepository.hasUnpaidInvoices('cust-1')).toBe(false);
    });
  });

  describe('hasOpenDispatch', () => {
    it('counts non-cancelled dispatch entries awaiting billing', async () => {
      vi.mocked(prisma.dispatchEntry.count).mockResolvedValue(1);
      const result = await customerRepository.hasOpenDispatch('cust-1');
      expect(prisma.dispatchEntry.count).toHaveBeenCalledWith({
        where: { customerId: 'cust-1', status: 'PENDING_BILLING', isCancelled: false },
      });
      expect(result).toBe(true);
    });
  });

  describe('findPricesByCustomerId', () => {
    it('includes the product relation with its unit', async () => {
      vi.mocked(prisma.customerPrice.findMany).mockResolvedValue([]);
      await customerRepository.findPricesByCustomerId('cust-1');
      expect(prisma.customerPrice.findMany).toHaveBeenCalledWith({
        where: { customerId: 'cust-1' },
        include: { product: { include: { unit: true } } },
      });
    });
  });
});
