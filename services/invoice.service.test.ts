import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DocStatus } from '@prisma/client';
import { invoiceService } from './invoice.service';
import { invoiceRepository } from '@/repositories/invoice.repository';
import { customerRepository } from '@/repositories/customer.repository';
import { NotFoundError, BadRequestError, AppError } from '@/lib/errors';
import { CreateInvoiceInput } from '@/validations/invoice';

vi.mock('@/repositories/invoice.repository', () => ({
  invoiceRepository: {
    findAll: vi.fn(),
    findStatsRows: vi.fn(),
    findById: vi.fn(),
    findSnapshotById: vi.fn(),
    findDispatchEntryForInvoicing: vi.fn(),
    findSettings: vi.fn(),
    createInvoiceTx: vi.fn(),
  },
}));

vi.mock('@/repositories/customer.repository', () => ({
  customerRepository: {
    findById: vi.fn(),
    findDefaultBillingProfile: vi.fn(),
    findBillingProfileById: vi.fn(),
  },
}));

const gujaratSettings = {
  id: 1,
  companyName: 'DigiERP Ink Distributors',
  companyAddress: 'Ahmedabad, Gujarat',
  companyState: 'Gujarat',
  companyGstin: '24AAAAA0000A1Z5',
  companyPan: 'AAAAA0000A',
  financialYearStart: 4,
};

const baseDispatchEntry = {
  id: 'de-1',
  challanNo: 'CH-001',
  customerId: 'cust-1',
  place: 'Ahmedabad',
  transport: 'ABC Transport',
  date: new Date('2026-07-01'),
  status: DocStatus.PENDING_BILLING,
  isCancelled: false,
  customer: {
    id: 'cust-1',
    firmName: 'Test Firm',
    address: 'Some Street',
    city: 'Ahmedabad',
    state: 'Gujarat',
    gstin: null,
  },
  items: [
    {
      productId: 'prod-1',
      quantity: 10,
      price: 100,
      customerLineInvoiceName: null,
      product: {
        name: 'Ink Red',
        lineId: 'line-1',
        packSize: 1,
        unit: { name: 'LTR' },
        colour: { name: 'Red' },
        taxClassId: null,
        taxClass: null,
        line: {
          id: 'line-1',
          kind: 'INK',
          name: 'Premium UV Ink',
          invoiceName: null,
          taxClass: { name: 'Ink', hsnCode: '3215', gstRate: 18 },
        },
      },
    },
  ],
};

const input: CreateInvoiceInput = { dispatchEntryId: 'de-1' };

const defaultGujaratProfile = {
  id: 'bp-default',
  customerId: 'cust-1',
  firmName: 'Test Firm',
  firmNameKey: 'test firm',
  address: 'Some Street',
  city: 'Ahmedabad',
  state: 'Gujarat',
  gstin: null,
  isDefault: true,
  isActive: true,
};

describe('InvoiceService', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(customerRepository, 'findDefaultBillingProfile').mockResolvedValue(
      defaultGujaratProfile as never
    );
  });

  describe('create', () => {
    it('throws NotFoundError with DISPATCH_ENTRY_NOT_FOUND when dispatch entry is missing', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(null);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'DISPATCH_ENTRY_NOT_FOUND',
      });
      await expect(invoiceService.create(input)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws BadRequestError with DISPATCH_ENTRY_CANCELLED when the dispatch entry is cancelled', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        isCancelled: true,
      } as never);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'DISPATCH_ENTRY_CANCELLED',
      });
      await expect(invoiceService.create(input)).rejects.toBeInstanceOf(BadRequestError);
    });

    it('throws BadRequestError with DISPATCH_ENTRY_ALREADY_BILLED when already billed', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        status: DocStatus.BILLED,
      } as never);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'DISPATCH_ENTRY_ALREADY_BILLED',
      });
    });

    it('throws AppError with SETTINGS_NOT_CONFIGURED when no settings row exists', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(null);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'SETTINGS_NOT_CONFIGURED',
      });
      await expect(invoiceService.create(input)).rejects.toBeInstanceOf(AppError);
    });

    it('computes CGST/SGST when customer state matches company state', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      const callArg = createSpy.mock.calls[0][0];
      // price 100 * qty 10 = 1000 base; gstRate 18% split -> 90 cgst + 90 sgst
      expect(callArg.items[0].cgst).toBeCloseTo(90);
      expect(callArg.items[0].sgst).toBeCloseTo(90);
      expect(callArg.items[0].igst).toBe(0);
      expect(callArg.totalAmount).toBeCloseTo(1180);
      expect(callArg.financialYearStartMonth).toBe(4);
    });

    it('computes IGST when default billing profile state differs from company state', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        customer: { ...baseDispatchEntry.customer, state: 'Maharashtra' },
      } as never);
      vi.spyOn(customerRepository, 'findDefaultBillingProfile').mockResolvedValue({
        ...defaultGujaratProfile,
        state: 'Maharashtra',
      } as never);
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      const callArg = createSpy.mock.calls[0][0];
      expect(callArg.items[0].igst).toBeCloseTo(180);
      expect(callArg.items[0].cgst).toBe(0);
      expect(callArg.items[0].sgst).toBe(0);
    });

    it('GST matrix: account Gujarat + profile Gujarat -> CGST_SGST', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        ...defaultGujaratProfile,
        id: 'bp-gj',
        isDefault: false,
        firmName: 'GJ Sister Entity',
        state: 'Gujarat',
      } as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-gj' });

      const callArg = createSpy.mock.calls[0][0];
      expect(callArg.items[0].cgst).toBeCloseTo(90);
      expect(callArg.items[0].sgst).toBeCloseTo(90);
      expect(callArg.items[0].igst).toBe(0);
      expect(callArg.billingProfileId).toBe('bp-gj');
      expect(callArg.billedToName).toBe('GJ Sister Entity');
      expect(callArg.customerSnapshot.firmName).toBe('GJ Sister Entity');
      expect(callArg.accountSnapshot).toEqual({ customerId: 'cust-1', firmName: 'Test Firm' });
    });

    it('GST matrix: account Gujarat + profile out-of-state -> IGST', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        ...defaultGujaratProfile,
        id: 'bp-mh',
        isDefault: false,
        firmName: 'MH Sister Entity',
        state: 'Maharashtra',
        gstin: '27CCCCC0000C1Z5',
      } as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-mh' });

      const callArg = createSpy.mock.calls[0][0];
      expect(callArg.items[0].igst).toBeCloseTo(180);
      expect(callArg.items[0].cgst).toBe(0);
      expect(callArg.items[0].sgst).toBe(0);
      expect(callArg.customerSnapshot).toMatchObject({
        firmName: 'MH Sister Entity',
        state: 'Maharashtra',
        gstin: '27CCCCC0000C1Z5',
      });
    });

    it('GST matrix: account out-of-state + profile Gujarat -> CGST_SGST', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        customer: { ...baseDispatchEntry.customer, state: 'Maharashtra' },
      } as never);
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        ...defaultGujaratProfile,
        id: 'bp-gj-branch',
        isDefault: false,
        firmName: 'GJ Branch LLP',
        state: 'Gujarat',
      } as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-gj-branch' });

      const callArg = createSpy.mock.calls[0][0];
      expect(callArg.items[0].cgst).toBeCloseTo(90);
      expect(callArg.items[0].sgst).toBeCloseTo(90);
      expect(callArg.items[0].igst).toBe(0);
      expect(callArg.customerId).toBe('cust-1');
    });

    it('I3: rejects a billing profile belonging to another customer', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        ...defaultGujaratProfile,
        id: 'bp-other',
        customerId: 'cust-999',
      } as never);

      await expect(
        invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-other' })
      ).rejects.toMatchObject({ code: 'INVALID_BILLING_PROFILE' });
    });

    it('I3: rejects an inactive billing profile', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue({
        ...defaultGujaratProfile,
        id: 'bp-inactive',
        isDefault: false,
        isActive: false,
      } as never);

      await expect(
        invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-inactive' })
      ).rejects.toMatchObject({ code: 'BILLING_PROFILE_INACTIVE' });
    });

    it('throws DEFAULT_BILLING_PROFILE_MISSING when no default profile exists (never silently self-heals)', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findDefaultBillingProfile').mockResolvedValue(null);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'DEFAULT_BILLING_PROFILE_MISSING',
      });
    });

    it('I6: renaming/updating the profile after invoicing does not alter captured billedToName or snapshot', async () => {
      const mutableProfile = {
        ...defaultGujaratProfile,
        id: 'bp-2',
        isDefault: false,
        firmName: 'Original Entity',
        state: 'Gujarat',
      };
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(customerRepository, 'findBillingProfileById').mockResolvedValue(
        mutableProfile as never
      );
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create({ dispatchEntryId: 'de-1', billingProfileId: 'bp-2' });

      // Simulate a subsequent profile rename & state change
      mutableProfile.firmName = 'Renamed Entity';
      mutableProfile.state = 'Delhi';

      const callArg = createSpy.mock.calls[0][0];
      expect(callArg.billedToName).toBe('Original Entity');
      expect(callArg.customerSnapshot.firmName).toBe('Original Entity');
      expect(callArg.customerSnapshot.state).toBe('Gujarat');
    });
  });

  describe('create — PRICE_NOT_SET guard', () => {
    it('throws BadRequestError with PRICE_NOT_SET when the stored price is 0', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        items: [{ ...baseDispatchEntry.items[0], price: 0 }],
      } as never);
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);

      await expect(invoiceService.create(input)).rejects.toMatchObject({ code: 'PRICE_NOT_SET' });
      await expect(invoiceService.create(input)).rejects.toBeInstanceOf(BadRequestError);
    });

    it('succeeds when the stored price is non-zero', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        baseDispatchEntry as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      vi.spyOn(invoiceRepository, 'createInvoiceTx').mockResolvedValue({ id: 'inv-1' } as never);

      await expect(invoiceService.create(input)).resolves.toEqual({ id: 'inv-1' });
    });
  });

  describe('create — null-HSN block', () => {
    it('throws BadRequestError with TAX_CLASS_MISSING_HSN when the effective tax class has no HSN code', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        items: [
          {
            ...baseDispatchEntry.items[0],
            product: {
              ...baseDispatchEntry.items[0].product,
              line: {
                ...baseDispatchEntry.items[0].product.line,
                taxClass: { name: 'Ink', hsnCode: null, gstRate: 18 },
              },
            },
          },
        ],
      } as never);
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);

      await expect(invoiceService.create(input)).rejects.toMatchObject({
        code: 'TAX_CLASS_MISSING_HSN',
      });
      await expect(invoiceService.create(input)).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  describe('printed-name resolution', () => {
    function inkDispatchEntry(overrides: {
      requestOverride?: string;
      customerLineInvoiceName?: string | null;
      lineInvoiceName?: string | null;
    }) {
      return {
        ...baseDispatchEntry,
        items: [
          {
            ...baseDispatchEntry.items[0],
            customerLineInvoiceName: overrides.customerLineInvoiceName ?? null,
            product: {
              ...baseDispatchEntry.items[0].product,
              line: {
                ...baseDispatchEntry.items[0].product.line,
                invoiceName: overrides.lineInvoiceName ?? null,
              },
            },
          },
        ],
      };
    }

    it('INK: uses the request-level printedNameOverride first, over customer and line names', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        inkDispatchEntry({
          customerLineInvoiceName: 'Customer Override',
          lineInvoiceName: 'Line Invoice Name',
        }) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create({
        dispatchEntryId: 'de-1',
        items: [{ productId: 'prod-1', printedNameOverride: 'Request Override' }],
      });

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe('Request Override – Red – 1 LTR');
    });

    it('INK: falls back to the remembered customer override when no request override is given', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        inkDispatchEntry({
          customerLineInvoiceName: 'Customer Override',
          lineInvoiceName: 'Line Invoice Name',
        }) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe(
        'Customer Override – Red – 1 LTR'
      );
    });

    it("INK: falls back to the line's invoiceName when no override exists", async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        inkDispatchEntry({ lineInvoiceName: 'Line Invoice Name' }) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe(
        'Line Invoice Name – Red – 1 LTR'
      );
    });

    it("INK: falls back to the line's name when neither override nor invoiceName exists", async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        inkDispatchEntry({}) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe(
        'Premium UV Ink – Red – 1 LTR'
      );
    });

    it('INK: omits the colour segment (no stray dash) for a colourless line, e.g. Flush', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue({
        ...baseDispatchEntry,
        items: [
          {
            ...baseDispatchEntry.items[0],
            customerLineInvoiceName: null,
            product: {
              ...baseDispatchEntry.items[0].product,
              colour: null,
              line: {
                ...baseDispatchEntry.items[0].product.line,
                name: 'Solvent Flush',
                invoiceName: null,
              },
            },
          },
        ],
      } as never);
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe('Solvent Flush – 1 LTR');
    });

    function nonInkDispatchEntry(
      kind: 'MACHINE' | 'SPARE_PART',
      overrides: { customerLineInvoiceName?: string | null; lineInvoiceName?: string | null }
    ) {
      return {
        ...baseDispatchEntry,
        items: [
          {
            ...baseDispatchEntry.items[0],
            customerLineInvoiceName: overrides.customerLineInvoiceName ?? null,
            product: {
              ...baseDispatchEntry.items[0].product,
              name: 'Konica 512i Head',
              packSize: null,
              colour: null,
              line: {
                ...baseDispatchEntry.items[0].product.line,
                kind,
                invoiceName: overrides.lineInvoiceName ?? null,
              },
            },
          },
        ],
      };
    }

    it('MACHINE: uses the customer/line override when set', async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        nonInkDispatchEntry('MACHINE', { customerLineInvoiceName: 'Custom Machine Name' }) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe('Custom Machine Name');
    });

    it("MACHINE/SPARE_PART: falls back to the product's own name when no override exists", async () => {
      vi.spyOn(invoiceRepository, 'findDispatchEntryForInvoicing').mockResolvedValue(
        nonInkDispatchEntry('SPARE_PART', {}) as never
      );
      vi.spyOn(invoiceRepository, 'findSettings').mockResolvedValue(gujaratSettings as never);
      const createSpy = vi
        .spyOn(invoiceRepository, 'createInvoiceTx')
        .mockResolvedValue({ id: 'inv-1' } as never);

      await invoiceService.create(input);

      expect(createSpy.mock.calls[0][0].items[0].printedName).toBe('Konica 512i Head');
    });
  });

  describe('getById', () => {
    it('throws NotFoundError when the invoice does not exist', async () => {
      vi.spyOn(invoiceRepository, 'findById').mockResolvedValue(null);
      await expect(invoiceService.getById('missing')).rejects.toThrow(NotFoundError);
    });
  });

  describe('getSnapshotById', () => {
    it('throws NotFoundError when the invoice does not exist', async () => {
      vi.spyOn(invoiceRepository, 'findSnapshotById').mockResolvedValue(null);
      await expect(invoiceService.getSnapshotById('missing')).rejects.toThrow(NotFoundError);
    });
  });

  describe('getSummary', () => {
    it('sums invoiced/paid from derived balanceDue and counts rows with balance outstanding', async () => {
      // findStatsRows now yields derived rows: totalAmount, status, balanceDue
      vi.spyOn(invoiceRepository, 'findStatsRows').mockResolvedValue([
        { totalAmount: 1000, status: 'ACTIVE', balanceDue: 0 }, // PAID
        { totalAmount: 500, status: 'ACTIVE', balanceDue: 300 }, // PARTIAL
        { totalAmount: 300, status: 'ACTIVE', balanceDue: 300 }, // UNPAID
      ] as never);

      const result = await invoiceService.getSummary({});

      expect(result).toEqual({
        totalInvoiced: 1800,
        outstanding: 600,
        paid: 1200,
        pendingCount: 2,
      });
    });
  });
});
