import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { customerService } from './customer.service';
import { customerRepository } from '@/repositories/customer.repository';
import { productRepository } from '@/repositories/product.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { NotFoundError, BadRequestError, ConflictError } from '@/lib/errors';

vi.mock('@/repositories/customer.repository', () => ({
  customerRepository: {
    findAll: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    hasUnpaidInvoices: vi.fn(),
    hasOpenDispatch: vi.fn(),
    findAllFirmNames: vi.fn(),
    findBillingProfilesByCustomerId: vi.fn(),
    findBillingProfileById: vi.fn(),
    createBillingProfile: vi.fn(),
    updateBillingProfile: vi.fn(),
    deactivateBillingProfile: vi.fn(),
    countInvoicesForBillingProfile: vi.fn(),
    deleteBillingProfile: vi.fn(),
    findAliasesByCustomerId: vi.fn(),
    findAliasById: vi.fn(),
    findAliasByKey: vi.fn(),
    createAlias: vi.fn(),
    deleteAlias: vi.fn(),
    findPricesByCustomerId: vi.fn(),
    setManualPrice: vi.fn(),
  },
}));

vi.mock('@/repositories/product.repository', () => ({
  productRepository: {
    findById: vi.fn(),
  },
}));

vi.mock('@/repositories/settings.repository', () => ({
  settingsRepository: {
    find: vi.fn(),
  },
}));

const gujaratSettings = {
  id: 1,
  companyName: 'Test Co',
  companyAddress: 'Addr',
  companyState: 'Gujarat',
  companyGstin: '24AAAAA0000A1Z5',
  companyPan: null,
  financialYearStart: 4,
};

const customer = {
  id: 'cust-1',
  firmName: 'Test Firm',
  state: 'Gujarat',
  gstin: null,
  pendingTotal: 0,
  creditLimit: 100000,
  billingProfiles: [
    {
      id: 'bp-default',
      customerId: 'cust-1',
      firmName: 'Test Firm',
      state: 'Gujarat',
      isDefault: true,
      isActive: true,
    },
  ],
  aliases: [],
};

describe('CustomerService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(settingsRepository, 'find').mockResolvedValue(gujaratSettings as never);
  });

  describe('getAll', () => {
    it('derives gstType from the DEFAULT billing profile state and computes isCreditBreached', async () => {
      vi.spyOn(customerRepository, 'findAll').mockResolvedValue({
        data: [
          {
            ...customer,
            id: 'c1',
            state: 'Maharashtra', // customer state intentionally differs to prove default profile wins
            creditLimit: 0,
            pendingTotal: 500000,
            billingProfiles: [{ isDefault: true, state: 'Gujarat' }],
          },
          {
            ...customer,
            id: 'c2',
            state: 'Gujarat',
            creditLimit: 100000,
            pendingTotal: 150000,
            billingProfiles: [{ isDefault: true, state: 'Maharashtra' }],
          },
          {
            ...customer,
            id: 'c3',
            state: 'gujarat',
            creditLimit: 100000,
            pendingTotal: 50000,
            billingProfiles: [{ isDefault: true, state: 'gujarat' }],
          },
        ],
        total: 3,
      } as never);

      const result = await customerService.getAll({ state: 'Gujarat', skip: 0, take: 10 });

      expect(result.total).toBe(3);
      expect(result.data[0]).toMatchObject({
        id: 'c1',
        gstType: 'CGST_SGST',
        isCreditBreached: false,
      });
      expect(result.data[1]).toMatchObject({
        id: 'c2',
        gstType: 'IGST',
        isCreditBreached: true,
      });
      expect(result.data[2]).toMatchObject({
        id: 'c3',
        gstType: 'CGST_SGST',
        isCreditBreached: false,
      });
    });
  });

  describe('getById', () => {
    it('throws NotFoundError when the customer does not exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(null);
      await expect(customerService.getById('missing')).rejects.toThrow(NotFoundError);
    });

    it('returns the customer with derived gstType (from default profile) and isCreditBreached', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue({
        ...customer,
        state: 'Gujarat',
        billingProfiles: [{ isDefault: true, state: 'Maharashtra' }],
        creditLimit: 10000,
        pendingTotal: 25000,
      } as never);
      await expect(customerService.getById('cust-1')).resolves.toMatchObject({
        id: 'cust-1',
        creditLimit: 10000,
        pendingTotal: 25000,
        gstType: 'IGST',
        isCreditBreached: true,
      });
    });
  });

  describe('update (I10)', () => {
    it('throws NotFoundError before attempting an update on a missing customer', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(null);
      const updateSpy = vi.spyOn(customerRepository, 'update');

      await expect(customerService.update('missing', { firmName: 'New Name' })).rejects.toThrow(
        NotFoundError
      );
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('rejects renaming a customer to match an existing alias key (CUSTOMER_NAME_CONFLICTS_WITH_ALIAS)', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findAliasByKey').mockResolvedValue({
        id: 'al-1',
        customerId: 'cust-2',
        alias: 'New Name',
        aliasKey: 'new name',
      } as never);
      const updateSpy = vi.spyOn(customerRepository, 'update');

      await expect(
        customerService.update('cust-1', { firmName: '  NEW   Name ' })
      ).rejects.toMatchObject({
        code: 'CUSTOMER_NAME_CONFLICTS_WITH_ALIAS',
      });
      expect(customerRepository.findAliasByKey).toHaveBeenCalledWith('new name');
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('updates an existing customer when firmName does not collide with any alias', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findAliasByKey').mockResolvedValue(null);
      vi.spyOn(customerRepository, 'update').mockResolvedValue({
        ...customer,
        firmName: 'New Name',
      } as never);

      const result = await customerService.update('cust-1', { firmName: 'New Name' });
      expect(result.firmName).toBe('New Name');
      expect(customerRepository.update).toHaveBeenCalledWith('cust-1', { firmName: 'New Name' });
    });
  });

  describe('billing profiles (I2, I8)', () => {
    it('blocks direct edits to the default billing profile', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-default',
        customerId: 'cust-1',
        isDefault: true,
        isActive: true,
      } as never);

      await expect(
        customerService.updateBillingProfile('cust-1', 'bp-default', { firmName: 'Hack' })
      ).rejects.toMatchObject({ code: 'DEFAULT_BILLING_PROFILE_IMMUTABLE' });
      expect(customerRepository.updateBillingProfile).not.toHaveBeenCalled();
    });

    it('blocks deactivating the default billing profile', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-default',
        customerId: 'cust-1',
        isDefault: true,
        isActive: true,
      } as never);

      await expect(
        customerService.deactivateBillingProfile('cust-1', 'bp-default')
      ).rejects.toBeInstanceOf(BadRequestError);
      expect(customerRepository.deactivateBillingProfile).not.toHaveBeenCalled();
    });

    it('blocks deleting the default billing profile', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-default',
        customerId: 'cust-1',
        isDefault: true,
        isActive: true,
      } as never);

      await expect(
        customerService.deleteBillingProfile('cust-1', 'bp-default')
      ).rejects.toMatchObject({ code: 'DEFAULT_BILLING_PROFILE_IMMUTABLE' });
      expect(customerRepository.deleteBillingProfile).not.toHaveBeenCalled();
    });

    it('blocks deleting a profile referenced by existing invoices (I8)', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-2',
        customerId: 'cust-1',
        isDefault: false,
        isActive: true,
      } as never);
      vi.spyOn(customerRepository, 'countInvoicesForBillingProfile').mockResolvedValue(2);

      await expect(customerService.deleteBillingProfile('cust-1', 'bp-2')).rejects.toMatchObject({
        code: 'BILLING_PROFILE_IN_USE',
      });
      expect(customerRepository.deleteBillingProfile).not.toHaveBeenCalled();
    });

    it('deletes an unused non-default profile', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-2',
        customerId: 'cust-1',
        isDefault: false,
        isActive: true,
      } as never);
      vi.spyOn(customerRepository, 'countInvoicesForBillingProfile').mockResolvedValue(0);

      await customerService.deleteBillingProfile('cust-1', 'bp-2');
      expect(customerRepository.deleteBillingProfile).toHaveBeenCalledWith('bp-2');
    });

    it('rejects editing a profile belonging to another customer', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        id: 'bp-other',
        customerId: 'cust-2',
        isDefault: false,
        isActive: true,
      } as never);

      await expect(
        customerService.updateBillingProfile('cust-1', 'bp-other', { state: 'Delhi' })
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('aliases (I9)', () => {
    it('rejects an alias that equals any customer normalized firmName', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findAllFirmNames').mockResolvedValue([
        { id: 'cust-2', firmName: 'Acme  Prints' },
      ]);

      await expect(
        customerService.createAlias('cust-1', { alias: 'Ａｃｍｅ Prints' })
      ).rejects.toMatchObject({ code: 'ALIAS_ALREADY_EXISTS' });
      expect(customerRepository.createAlias).not.toHaveBeenCalled();
    });

    it('maps concurrent duplicate alias P2002 error to ALIAS_ALREADY_EXISTS', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findAllFirmNames').mockResolvedValue([
        { id: 'cust-1', firmName: 'Test Firm' },
      ]);
      vi.spyOn(customerRepository, 'createAlias').mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        })
      );

      await expect(
        customerService.createAlias('cust-1', { alias: 'Shared Nickname' })
      ).rejects.toBeInstanceOf(ConflictError);
      await expect(
        customerService.createAlias('cust-1', { alias: 'Shared Nickname' })
      ).rejects.toMatchObject({ code: 'ALIAS_ALREADY_EXISTS' });
    });

    it('creates an alias with normalized key when unique and non-colliding', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findAllFirmNames').mockResolvedValue([
        { id: 'cust-1', firmName: 'Test Firm' },
      ]);
      vi.spyOn(customerRepository, 'createAlias').mockResolvedValue({
        id: 'al-1',
        customerId: 'cust-1',
        alias: 'TF  Old',
        aliasKey: 'tf old',
      } as never);

      const result = await customerService.createAlias('cust-1', { alias: '  TF  Old ' });
      expect(customerRepository.createAlias).toHaveBeenCalledWith('cust-1', 'TF  Old', 'tf old');
      expect(result.aliasKey).toBe('tf old');
    });
  });

  describe('delete', () => {
    it('throws NotFoundError when the customer does not exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(null);
      await expect(customerService.delete('missing')).rejects.toThrow(NotFoundError);
    });

    it('blocks deactivation when the customer has unpaid invoices', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'hasUnpaidInvoices').mockResolvedValue(true);
      const softDeleteSpy = vi.spyOn(customerRepository, 'softDelete');

      await expect(customerService.delete('cust-1')).rejects.toThrow(
        expect.objectContaining({ code: 'CUSTOMER_HAS_UNPAID_INVOICES' })
      );
      expect(softDeleteSpy).not.toHaveBeenCalled();
    });

    it('blocks deactivation when the customer has dispatch entries awaiting billing', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'hasUnpaidInvoices').mockResolvedValue(false);
      vi.spyOn(customerRepository, 'hasOpenDispatch').mockResolvedValue(true);
      const softDeleteSpy = vi.spyOn(customerRepository, 'softDelete');

      await expect(customerService.delete('cust-1')).rejects.toThrow(
        expect.objectContaining({ code: 'CUSTOMER_HAS_OPEN_DISPATCH' })
      );
      expect(softDeleteSpy).not.toHaveBeenCalled();
    });

    it('soft-deletes a customer with no unpaid invoices or open dispatch', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'hasUnpaidInvoices').mockResolvedValue(false);
      vi.spyOn(customerRepository, 'hasOpenDispatch').mockResolvedValue(false);
      vi.spyOn(customerRepository, 'softDelete').mockResolvedValue({
        ...customer,
        isActive: false,
      } as never);

      await customerService.delete('cust-1');
      expect(customerRepository.softDelete).toHaveBeenCalledWith('cust-1');
    });
  });

  describe('setManualPrice', () => {
    it('throws NotFoundError when the customer does not exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(null);
      await expect(customerService.setManualPrice('missing', 'prod-1', 100)).rejects.toThrow(
        NotFoundError
      );
    });

    it('throws NotFoundError when the product does not exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(productRepository, 'findById').mockResolvedValue(null);
      await expect(customerService.setManualPrice('cust-1', 'missing', 100)).rejects.toThrow(
        NotFoundError
      );
    });

    it('sets a manual price when both customer and product exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(productRepository, 'findById').mockResolvedValue({ id: 'prod-1' } as never);
      vi.spyOn(customerRepository, 'setManualPrice').mockResolvedValue({
        id: 'cp-1',
        customerId: 'cust-1',
        productId: 'prod-1',
        price: 100,
        isManual: true,
      } as never);

      const result = await customerService.setManualPrice('cust-1', 'prod-1', 100);
      expect(customerRepository.setManualPrice).toHaveBeenCalledWith('cust-1', 'prod-1', 100);
      expect(result.isManual).toBe(true);
    });
  });

  describe('getPrices', () => {
    it('throws NotFoundError when the customer does not exist', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(null);
      await expect(customerService.getPrices('missing')).rejects.toThrow(NotFoundError);
    });

    it('returns customer prices when the customer exists', async () => {
      vi.spyOn(customerRepository, 'findById').mockResolvedValue(customer as never);
      vi.spyOn(customerRepository, 'findPricesByCustomerId').mockResolvedValue([] as never);

      await expect(customerService.getPrices('cust-1')).resolves.toEqual([]);
    });
  });
});
