import prisma from '@/lib/prisma';
import { BillingMode, Prisma, RecordStatus } from '@prisma/client';
import { getInvoiceBalance, getCustomerPendingTotal, round2, toNumber } from '@/lib/balance';
import { AppError } from '@/lib/errors';
import { normalizeName } from '@/lib/normalize';
import {
  CreateCustomerInput,
  UpdateCustomerInput,
  CreateCustomerLineInvoiceNameInput,
  UpdateCustomerLineInvoiceNameInput,
  CreateBillingProfileInput,
  UpdateBillingProfileInput,
} from '@/validations/customer';

const lineInvoiceNameInclude = {
  line: { select: { name: true, kind: true } },
};

const billingProfileOrderBy: Prisma.BillingProfileOrderByWithRelationInput[] = [
  { isDefault: 'desc' },
  { firmName: 'asc' },
];

export interface CreateCustomerWithDefaultProfileData {
  firmName: string;
  state: string;
  contactPerson?: string | null;
  address?: string | null;
  city?: string | null;
  gstin?: string | null;
  phone?: string | null;
  email?: string | null;
  creditLimit?: number;
  billingMode?: BillingMode;
}

/**
 * Shared transactional helper used by every customer creation path
 * (customers API and inquiry conversion) so every customer is atomically
 * created with exactly one default BillingProfile (I1).
 */
export async function createCustomerWithDefaultProfile(
  tx: Prisma.TransactionClient,
  data: CreateCustomerWithDefaultProfileData
) {
  const customer = await tx.customer.create({
    data: {
      firmName: data.firmName,
      state: data.state,
      contactPerson: data.contactPerson,
      address: data.address,
      city: data.city,
      gstin: data.gstin,
      phone: data.phone,
      email: data.email,
      creditLimit: data.creditLimit ?? 0,
      ...(data.billingMode !== undefined && { billingMode: data.billingMode }),
    },
  });

  const defaultProfile = await tx.billingProfile.create({
    data: {
      customerId: customer.id,
      firmName: customer.firmName,
      firmNameKey: normalizeName(customer.firmName),
      address: customer.address ?? null,
      city: customer.city ?? null,
      state: customer.state,
      gstin: customer.gstin ?? null,
      isDefault: true,
      isActive: true,
    },
  });

  return { ...customer, billingProfiles: [defaultProfile] };
}

export class CustomerRepository {
  async findAll(params: {
    search?: string;
    isActive?: boolean;
    state?: string;
    skip?: number;
    take?: number;
  }) {
    const { search, isActive, state, skip, take } = params;
    const normalizedSearch = search ? normalizeName(search) : undefined;
    const where: Prisma.CustomerWhereInput = {
      ...(isActive !== undefined && { isActive }),
      ...(state && { state: { equals: state, mode: 'insensitive' } }),
      ...(search && {
        OR: [
          { firmName: { contains: search, mode: 'insensitive' } },
          { gstin: { contains: search, mode: 'insensitive' } },
          { city: { contains: search, mode: 'insensitive' } },
          ...(normalizedSearch
            ? [{ aliases: { some: { aliasKey: { contains: normalizedSearch } } } }]
            : []),
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        include: {
          billingProfiles: { orderBy: billingProfileOrderBy },
        },
        orderBy: { firmName: 'asc' },
        skip,
        take,
      }),
      prisma.customer.count({ where }),
    ]);

    const pendingByCustomer = await this.getPendingTotalsByCustomerIds(rows.map((r) => r.id));

    const data = rows.map((row) => ({
      ...row,
      pendingTotal: pendingByCustomer.get(row.id) ?? 0,
    }));

    return { data, total };
  }

  /**
   * Batched pendingTotal for a list of customers using grouped SUM queries
   * (no N+1 per-row queries and no full child-row transfer).
   */
  async getPendingTotalsByCustomerIds(customerIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (customerIds.length === 0) return map;

    const [invoiceSums, paymentSums] = await Promise.all([
      prisma.invoice.groupBy({
        by: ['customerId'],
        where: { customerId: { in: customerIds }, status: RecordStatus.ACTIVE },
        _sum: { totalAmount: true },
      }),
      prisma.payment.groupBy({
        by: ['customerId'],
        where: { customerId: { in: customerIds }, status: RecordStatus.ACTIVE },
        _sum: { amount: true },
      }),
    ]);

    for (const id of customerIds) {
      map.set(id, 0);
    }
    for (const row of invoiceSums) {
      map.set(
        row.customerId,
        round2((map.get(row.customerId) ?? 0) + toNumber(row._sum.totalAmount ?? 0))
      );
    }
    for (const row of paymentSums) {
      map.set(
        row.customerId,
        round2((map.get(row.customerId) ?? 0) - toNumber(row._sum.amount ?? 0))
      );
    }
    return map;
  }

  async findById(id: string) {
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        invoices: { select: { totalAmount: true, status: true } },
        payments: { select: { amount: true, status: true } },
        billingProfiles: {
          orderBy: billingProfileOrderBy,
          include: { _count: { select: { invoices: true } } },
        },
        aliases: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!customer) return null;
    const { invoices, payments, ...rest } = customer;
    return { ...rest, pendingTotal: getCustomerPendingTotal({ invoices, payments }) };
  }

  async create(data: CreateCustomerInput) {
    return prisma.$transaction((tx: Prisma.TransactionClient) =>
      createCustomerWithDefaultProfile(tx, data)
    );
  }

  async update(id: string, data: UpdateCustomerInput) {
    const mirrorsProfile =
      data.firmName !== undefined ||
      data.address !== undefined ||
      data.city !== undefined ||
      data.state !== undefined ||
      data.gstin !== undefined;

    if (!mirrorsProfile) {
      return prisma.customer.update({ where: { id }, data });
    }

    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const updated = await tx.customer.update({ where: { id }, data });

      const defaultProfile = await tx.billingProfile.findFirst({
        where: { customerId: id, isDefault: true },
        select: { id: true },
      });
      if (!defaultProfile) {
        throw new AppError(
          500,
          'Default billing profile is missing for this customer',
          'DEFAULT_BILLING_PROFILE_MISSING'
        );
      }

      await tx.billingProfile.update({
        where: { id: defaultProfile.id },
        data: {
          firmName: updated.firmName,
          firmNameKey: normalizeName(updated.firmName),
          address: updated.address ?? null,
          city: updated.city ?? null,
          state: updated.state,
          gstin: updated.gstin ?? null,
        },
      });

      return updated;
    });
  }

  async softDelete(id: string) {
    return prisma.customer.update({ where: { id }, data: { isActive: false } });
  }

  /** Any ACTIVE invoice with a derived balanceDue > 0 keeps the customer financially active. */
  async hasUnpaidInvoices(id: string): Promise<boolean> {
    const invoices = await prisma.invoice.findMany({
      where: { customerId: id, status: RecordStatus.ACTIVE },
      select: {
        totalAmount: true,
        paymentAllocations: {
          where: { payment: { status: RecordStatus.ACTIVE } },
          select: { amount: true },
        },
      },
    });
    return invoices.some((inv) => {
      const balanceDue = getInvoiceBalance(
        inv.totalAmount,
        inv.paymentAllocations.map((a) => ({
          amount: a.amount,
          paymentStatus: RecordStatus.ACTIVE,
        }))
      );
      return balanceDue > 0.005;
    });
  }

  /** Derived running balance: SUM(ACTIVE invoice totals) − SUM(ACTIVE payment amounts). */
  async getPendingTotal(id: string): Promise<number> {
    const [invoices, payments] = await Promise.all([
      prisma.invoice.findMany({
        where: { customerId: id },
        select: { totalAmount: true, status: true },
      }),
      prisma.payment.findMany({
        where: { customerId: id },
        select: { amount: true, status: true },
      }),
    ]);
    return getCustomerPendingTotal({ invoices, payments });
  }

  /** A dispatch still awaiting billing (not cancelled) blocks deactivation. */
  async hasOpenDispatch(id: string): Promise<boolean> {
    const count = await prisma.dispatchEntry.count({
      where: { customerId: id, status: 'PENDING_BILLING', isCancelled: false },
    });
    return count > 0;
  }

  async findAllFirmNames(): Promise<{ id: string; firmName: string }[]> {
    return prisma.customer.findMany({ select: { id: true, firmName: true } });
  }

  // ---- Billing Profiles ----

  async findBillingProfilesByCustomerId(customerId: string) {
    return prisma.billingProfile.findMany({
      where: { customerId },
      orderBy: billingProfileOrderBy,
      include: { _count: { select: { invoices: true } } },
    });
  }

  async findBillingProfileById(id: string) {
    return prisma.billingProfile.findUnique({
      where: { id },
      include: { _count: { select: { invoices: true } } },
    });
  }

  async findDefaultBillingProfile(customerId: string) {
    return prisma.billingProfile.findFirst({
      where: { customerId, isDefault: true },
    });
  }

  async createBillingProfile(customerId: string, data: CreateBillingProfileInput) {
    return prisma.billingProfile.create({
      data: {
        customerId,
        firmName: data.firmName,
        firmNameKey: normalizeName(data.firmName),
        address: data.address ?? null,
        city: data.city ?? null,
        state: data.state,
        gstin: data.gstin ?? null,
        isDefault: false,
        isActive: true,
      },
      include: { _count: { select: { invoices: true } } },
    });
  }

  async updateBillingProfile(id: string, data: UpdateBillingProfileInput) {
    const updateData: Prisma.BillingProfileUpdateInput = {
      ...(data.firmName !== undefined && {
        firmName: data.firmName,
        firmNameKey: normalizeName(data.firmName),
      }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.city !== undefined && { city: data.city }),
      ...(data.state !== undefined && { state: data.state }),
      ...(data.gstin !== undefined && { gstin: data.gstin }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    };

    return prisma.billingProfile.update({
      where: { id },
      data: updateData,
      include: { _count: { select: { invoices: true } } },
    });
  }

  async deactivateBillingProfile(id: string) {
    return prisma.billingProfile.update({
      where: { id },
      data: { isActive: false },
      include: { _count: { select: { invoices: true } } },
    });
  }

  async countInvoicesForBillingProfile(id: string): Promise<number> {
    return prisma.invoice.count({ where: { billingProfileId: id } });
  }

  async deleteBillingProfile(id: string) {
    await prisma.billingProfile.delete({ where: { id } });
  }

  // ---- Customer Aliases ----

  async findAliasesByCustomerId(customerId: string) {
    return prisma.customerAlias.findMany({
      where: { customerId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findAliasById(id: string) {
    return prisma.customerAlias.findUnique({ where: { id } });
  }

  async findAliasByKey(aliasKey: string) {
    return prisma.customerAlias.findUnique({ where: { aliasKey } });
  }

  async createAlias(customerId: string, alias: string, aliasKey: string) {
    return prisma.customerAlias.create({
      data: { customerId, alias, aliasKey },
    });
  }

  async deleteAlias(id: string) {
    await prisma.customerAlias.delete({ where: { id } });
  }

  // ---- Customer Prices ----

  async findPricesByCustomerId(customerId: string) {
    return prisma.customerPrice.findMany({
      where: { customerId },
      include: { product: { include: { unit: true } } },
    });
  }

  /** Price-change audit trail for a customer (optionally scoped to one product). */
  async findPriceHistoryByCustomerId(customerId: string, productId?: string) {
    const rows = await prisma.priceHistory.findMany({
      where: { customerId, ...(productId && { productId }) },
      include: { product: { select: { name: true, unit: true } } },
      orderBy: { recordedAt: 'desc' },
    });
    return rows.map((row) => ({ ...row, price: Number(row.price) }));
  }

  /**
   * Set a manually-negotiated price for a customer/product. Marks the price as
   * manual (so auto-invoicing will not overwrite it) and records a MANUAL entry
   * in the price-history audit trail. Returns the price as a plain number.
   */
  async setManualPrice(customerId: string, productId: string, price: number) {
    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const customerPrice = await tx.customerPrice.upsert({
        where: { customerId_productId: { customerId, productId } },
        create: { customerId, productId, price, isManual: true },
        update: { price, isManual: true },
        include: { product: true },
      });

      await tx.priceHistory.create({
        data: { customerId, productId, price, source: 'MANUAL' },
      });

      return customerPrice;
    });

    return { ...result, price: Number(result.price) };
  }

  async findLineInvoiceNamesByCustomerId(customerId: string) {
    return prisma.customerLineInvoiceName.findMany({
      where: { customerId },
      include: lineInvoiceNameInclude,
      orderBy: { line: { name: 'asc' } },
    });
  }

  async findLineInvoiceNameById(id: string) {
    return prisma.customerLineInvoiceName.findUnique({ where: { id } });
  }

  async createLineInvoiceName(customerId: string, data: CreateCustomerLineInvoiceNameInput) {
    return prisma.customerLineInvoiceName.create({
      data: { customerId, lineId: data.lineId, name: data.name },
      include: lineInvoiceNameInclude,
    });
  }

  async updateLineInvoiceName(id: string, data: UpdateCustomerLineInvoiceNameInput) {
    return prisma.customerLineInvoiceName.update({
      where: { id },
      data,
      include: lineInvoiceNameInclude,
    });
  }

  async deleteLineInvoiceName(id: string) {
    await prisma.customerLineInvoiceName.delete({ where: { id } });
  }
}

export const customerRepository = new CustomerRepository();
