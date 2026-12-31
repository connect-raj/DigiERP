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
    billingProfile: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    customerAlias: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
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
    $transaction: vi.fn(),
  },
}));

describe('CustomerRepository', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.mocked(prisma.$transaction).mockImplementation(
      (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma)
    );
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
          include: {
            billingProfiles: { orderBy: [{ isDefault: 'desc' }, { firmName: 'asc' }] },
          },
        })
      );
    });

    it('searches across firmName, gstin, city, and normalized customer aliases with matching count', async () => {
      vi.mocked(prisma.customer.findMany).mockResolvedValue([
        { id: 'c1', firmName: 'Acme Pvt Ltd', state: 'Gujarat', creditLimit: 0 },
      ] as never);
      vi.mocked(prisma.customer.count).mockResolvedValue(1);
      vi.mocked(prisma.invoice.groupBy).mockResolvedValue([]);
      vi.mocked(prisma.payment.groupBy).mockResolvedValue([]);

      const result = await customerRepository.findAll({
        search: '  Ａｃｍｅ   Alias ',
        skip: 0,
        take: 20,
      });

      const expectedWhere = {
        OR: [
          { firmName: { contains: '  Ａｃｍｅ   Alias ', mode: 'insensitive' } },
          { gstin: { contains: '  Ａｃｍｅ   Alias ', mode: 'insensitive' } },
          { city: { contains: '  Ａｃｍｅ   Alias ', mode: 'insensitive' } },
          { aliases: { some: { aliasKey: { contains: 'acme alias' } } } },
        ],
      };

      expect(prisma.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expectedWhere, skip: 0, take: 20 })
      );
      expect(prisma.customer.count).toHaveBeenCalledWith({ where: expectedWhere });
      expect(result.total).toBe(1);
      expect(result.data[0].firmName).toBe('Acme Pvt Ltd');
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

  describe('create (I1)', () => {
    it('creates customer and its default BillingProfile in one transaction with creditLimit defaulting to 0', async () => {
      const createdCustomer = {
        id: 'cust-1',
        firmName: '  Test  Firm ',
        address: 'Ring Road',
        city: 'Ahmedabad',
        state: 'Gujarat',
        gstin: '24AAAAA0000A1Z5',
      };
      vi.mocked(prisma.customer.create).mockResolvedValue(createdCustomer as never);
      vi.mocked(prisma.billingProfile.create).mockResolvedValue({
        id: 'bp-1',
        customerId: 'cust-1',
        isDefault: true,
      } as never);

      const result = await customerRepository.create({
        firmName: '  Test  Firm ',
        address: 'Ring Road',
        city: 'Ahmedabad',
        state: 'Gujarat',
        gstin: '24AAAAA0000A1Z5',
      });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.customer.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ creditLimit: 0 }),
      });
      expect(prisma.billingProfile.create).toHaveBeenCalledWith({
        data: {
          customerId: 'cust-1',
          firmName: '  Test  Firm ',
          firmNameKey: 'test firm',
          address: 'Ring Road',
          city: 'Ahmedabad',
          state: 'Gujarat',
          gstin: '24AAAAA0000A1Z5',
          isDefault: true,
          isActive: true,
        },
      });
      expect(result.billingProfiles).toHaveLength(1);
      expect(result.billingProfiles[0].isDefault).toBe(true);
    });

    it('passes through an explicit creditLimit', async () => {
      vi.mocked(prisma.customer.create).mockResolvedValue({
        id: 'cust-1',
        firmName: 'Test Firm',
        state: 'Gujarat',
      } as never);
      vi.mocked(prisma.billingProfile.create).mockResolvedValue({
        id: 'bp-1',
        isDefault: true,
      } as never);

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

  describe('update (I2)', () => {
    it('updates customer and mirrors changes onto its default profile in the same transaction', async () => {
      vi.mocked(prisma.customer.update).mockResolvedValue({
        id: 'cust-1',
        firmName: 'New  Name',
        address: 'New Addr',
        city: 'Surat',
        state: 'Gujarat',
        gstin: null,
      } as never);
      vi.mocked(prisma.billingProfile.findFirst).mockResolvedValue({ id: 'bp-default' } as never);
      vi.mocked(prisma.billingProfile.update).mockResolvedValue({} as never);

      await customerRepository.update('cust-1', { firmName: 'New  Name' });

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.customer.update).toHaveBeenCalledWith({
        where: { id: 'cust-1' },
        data: { firmName: 'New  Name' },
      });
      expect(prisma.billingProfile.update).toHaveBeenCalledWith({
        where: { id: 'bp-default' },
        data: {
          firmName: 'New  Name',
          firmNameKey: 'new name',
          address: 'New Addr',
          city: 'Surat',
          state: 'Gujarat',
          gstin: null,
        },
      });
    });

    it('throws DEFAULT_BILLING_PROFILE_MISSING instead of self-healing if default profile is absent', async () => {
      vi.mocked(prisma.customer.update).mockResolvedValue({
        id: 'cust-1',
        firmName: 'New Name',
        state: 'Gujarat',
      } as never);
      vi.mocked(prisma.billingProfile.findFirst).mockResolvedValue(null);

      await expect(customerRepository.update('cust-1', { firmName: 'New Name' })).rejects.toMatchObject(
        { code: 'DEFAULT_BILLING_PROFILE_MISSING' }
      );
      expect(prisma.billingProfile.create).not.toHaveBeenCalled();
    });

    it('updates directly without touching BillingProfile when only non-mirrored fields change', async () => {
      vi.mocked(prisma.customer.update).mockResolvedValue({ id: 'cust-1' } as never);

      await customerRepository.update('cust-1', { creditLimit: 75000 });

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.billingProfile.update).not.toHaveBeenCalled();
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
