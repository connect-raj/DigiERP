import { Prisma } from '@prisma/client';
import { customerRepository } from '@/repositories/customer.repository';
import { productRepository } from '@/repositories/product.repository';
import { productLineRepository } from '@/repositories/product-line.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { determineGstType } from '@/lib/gst';
import { normalizeName } from '@/lib/normalize';
import { toNumber, type Decimalish } from '@/lib/balance';
import { NotFoundError, BadRequestError, ConflictError } from '@/lib/errors';
import {
  CreateCustomerInput,
  UpdateCustomerInput,
  CreateCustomerLineInvoiceNameInput,
  UpdateCustomerLineInvoiceNameInput,
  CreateBillingProfileInput,
  UpdateBillingProfileInput,
  CreateCustomerAliasInput,
} from '@/validations/customer';

function withDerivedFields<
  T extends {
    creditLimit: Decimalish;
    pendingTotal: number;
    billingProfiles?: { isDefault: boolean; state: string }[];
  },
>(customer: T, companyState: string | null) {
  const creditLimit = toNumber(customer.creditLimit);
  const defaultProfile = customer.billingProfiles?.find((p) => p.isDefault);
  const gstState = defaultProfile?.state ?? null;
  return {
    ...customer,
    creditLimit,
    gstType: companyState && gstState ? determineGstType(companyState, gstState) : null,
    isCreditBreached: creditLimit > 0 && customer.pendingTotal > creditLimit,
  };
}

export class CustomerService {
  async getAll(params: {
    search?: string;
    isActive?: boolean;
    state?: string;
    skip?: number;
    take?: number;
  }) {
    const [{ data, total }, settings] = await Promise.all([
      customerRepository.findAll(params),
      settingsRepository.find(),
    ]);
    const companyState = settings?.companyState ?? null;
    return {
      data: data.map((c) => withDerivedFields(c, companyState)),
      total,
    };
  }

  async getById(id: string) {
    const [customer, settings] = await Promise.all([
      customerRepository.findById(id),
      settingsRepository.find(),
    ]);
    if (!customer) {
      throw new NotFoundError(`Customer with id '${id}' not found`);
    }
    return withDerivedFields(customer, settings?.companyState ?? null);
  }

  async create(data: CreateCustomerInput) {
    return customerRepository.create(data);
  }

  async update(id: string, data: UpdateCustomerInput) {
    await this.getById(id);

    if (data.firmName !== undefined) {
      const normalizedFirmName = normalizeName(data.firmName);
      const conflictingAlias = await customerRepository.findAliasByKey(normalizedFirmName);
      if (conflictingAlias) {
        throw new ConflictError(
          `Customer name '${data.firmName}' conflicts with an existing alias`,
          'CUSTOMER_NAME_CONFLICTS_WITH_ALIAS'
        );
      }
    }

    try {
      return await customerRepository.update(id, data);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError(
          'A billing profile with this firm name already exists for this customer',
          'BILLING_PROFILE_ALREADY_EXISTS'
        );
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    await this.getById(id);

    if (await customerRepository.hasUnpaidInvoices(id)) {
      throw new BadRequestError(
        'Cannot deactivate a customer with unpaid invoices',
        'CUSTOMER_HAS_UNPAID_INVOICES'
      );
    }
    if (await customerRepository.hasOpenDispatch(id)) {
      throw new BadRequestError(
        'Cannot deactivate a customer with dispatch entries awaiting billing',
        'CUSTOMER_HAS_OPEN_DISPATCH'
      );
    }

    await customerRepository.softDelete(id);
  }

  // ---- Billing Profiles ----

  async getBillingProfiles(customerId: string) {
    await this.getById(customerId);
    return customerRepository.findBillingProfilesByCustomerId(customerId);
  }

  async createBillingProfile(customerId: string, data: CreateBillingProfileInput) {
    await this.getById(customerId);
    try {
      return await customerRepository.createBillingProfile(customerId, data);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError(
          `A billing profile named '${data.firmName}' already exists for this customer`,
          'BILLING_PROFILE_ALREADY_EXISTS'
        );
      }
      throw error;
    }
  }

  async updateBillingProfile(
    customerId: string,
    profileId: string,
    data: UpdateBillingProfileInput
  ) {
    await this.getById(customerId);
    const existing = await this.getBillingProfileForCustomer(customerId, profileId);

    if (existing.isDefault) {
      throw new BadRequestError(
        'Default billing profile mirrors the customer record and cannot be edited directly. Update the customer instead.',
        'DEFAULT_BILLING_PROFILE_IMMUTABLE'
      );
    }

    try {
      return await customerRepository.updateBillingProfile(profileId, data);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError(
          'A billing profile with this firm name already exists for this customer',
          'BILLING_PROFILE_ALREADY_EXISTS'
        );
      }
      throw error;
    }
  }

  async deactivateBillingProfile(customerId: string, profileId: string) {
    await this.getById(customerId);
    const existing = await this.getBillingProfileForCustomer(customerId, profileId);

    if (existing.isDefault) {
      throw new BadRequestError(
        'Default billing profile cannot be deactivated',
        'DEFAULT_BILLING_PROFILE_IMMUTABLE'
      );
    }

    return customerRepository.deactivateBillingProfile(profileId);
  }

  async deleteBillingProfile(customerId: string, profileId: string): Promise<void> {
    await this.getById(customerId);
    const existing = await this.getBillingProfileForCustomer(customerId, profileId);

    if (existing.isDefault) {
      throw new BadRequestError(
        'Default billing profile cannot be deleted',
        'DEFAULT_BILLING_PROFILE_IMMUTABLE'
      );
    }

    const invoiceCount = await customerRepository.countInvoicesForBillingProfile(profileId);
    if (invoiceCount > 0) {
      throw new ConflictError(
        'Cannot delete a billing profile referenced by existing invoices. Deactivate it instead.',
        'BILLING_PROFILE_IN_USE'
      );
    }

    await customerRepository.deleteBillingProfile(profileId);
  }

  private async getBillingProfileForCustomer(customerId: string, profileId: string) {
    const existing = await customerRepository.findBillingProfileById(profileId);
    if (!existing || existing.customerId !== customerId) {
      throw new NotFoundError(
        `Billing profile with id '${profileId}' not found for this customer`,
        'BILLING_PROFILE_NOT_FOUND'
      );
    }
    return existing;
  }

  // ---- Customer Aliases ----

  async getAliases(customerId: string) {
    await this.getById(customerId);
    return customerRepository.findAliasesByCustomerId(customerId);
  }

  async createAlias(customerId: string, data: CreateCustomerAliasInput) {
    await this.getById(customerId);

    const alias = data.alias.trim();
    const aliasKey = normalizeName(alias);
    if (!aliasKey) {
      throw new BadRequestError('Alias is required');
    }

    // I9: aliasKey cannot equal any customer's normalized firmName
    const customers = await customerRepository.findAllFirmNames();
    const conflictingCustomer = customers.find((c) => normalizeName(c.firmName) === aliasKey);
    if (conflictingCustomer) {
      throw new ConflictError(
        `Alias '${alias}' conflicts with existing customer '${conflictingCustomer.firmName}'`,
        'ALIAS_ALREADY_EXISTS'
      );
    }

    try {
      return await customerRepository.createAlias(customerId, alias, aliasKey);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError(
          `Alias '${alias}' is already assigned to a customer`,
          'ALIAS_ALREADY_EXISTS'
        );
      }
      throw error;
    }
  }

  async deleteAlias(customerId: string, aliasId: string): Promise<void> {
    await this.getById(customerId);
    const existing = await customerRepository.findAliasById(aliasId);
    if (!existing || existing.customerId !== customerId) {
      throw new NotFoundError(`Alias with id '${aliasId}' not found for this customer`);
    }
    await customerRepository.deleteAlias(aliasId);
  }

  // ---- Customer Prices ----

  async getPrices(id: string) {
    await this.getById(id);
    return customerRepository.findPricesByCustomerId(id);
  }

  async getPriceHistory(id: string, productId?: string) {
    await this.getById(id);
    return customerRepository.findPriceHistoryByCustomerId(id, productId);
  }

  async setManualPrice(customerId: string, productId: string, price: number) {
    await this.getById(customerId);

    const product = await productRepository.findById(productId);
    if (!product) {
      throw new NotFoundError(`Product with id '${productId}' not found`);
    }

    return customerRepository.setManualPrice(customerId, productId, price);
  }

  async getLineInvoiceNames(id: string) {
    await this.getById(id);
    return customerRepository.findLineInvoiceNamesByCustomerId(id);
  }

  async createLineInvoiceName(customerId: string, data: CreateCustomerLineInvoiceNameInput) {
    await this.getById(customerId);

    const line = await productLineRepository.findById(data.lineId);
    if (!line) {
      throw new NotFoundError(`Product line with id '${data.lineId}' not found`);
    }
    if (!line.isActive) {
      throw new BadRequestError(`Product line '${line.name}' is not active`);
    }

    try {
      return await customerRepository.createLineInvoiceName(customerId, data);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestError(
          'An invoice name for this product line already exists for this customer — edit the existing entry instead.',
          'CUSTOMER_LINE_INVOICE_NAME_ALREADY_EXISTS'
        );
      }
      throw error;
    }
  }

  async updateLineInvoiceName(
    customerId: string,
    id: string,
    data: UpdateCustomerLineInvoiceNameInput
  ) {
    await this.getById(customerId);
    await this.getLineInvoiceNameForCustomer(customerId, id);
    return customerRepository.updateLineInvoiceName(id, data);
  }

  async deleteLineInvoiceName(customerId: string, id: string): Promise<void> {
    await this.getById(customerId);
    await this.getLineInvoiceNameForCustomer(customerId, id);
    await customerRepository.deleteLineInvoiceName(id);
  }

  private async getLineInvoiceNameForCustomer(customerId: string, id: string) {
    const existing = await customerRepository.findLineInvoiceNameById(id);
    if (!existing || existing.customerId !== customerId) {
      throw new NotFoundError(`Invoice name with id '${id}' not found for this customer`);
    }
    return existing;
  }
}

export const customerService = new CustomerService();
