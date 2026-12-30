import { z } from 'zod';

const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const createCustomerSchema = z.object({
  firmName: z.string().min(1, 'Firm name is required'),
  state: z.string().min(1, 'State is required'),
  contactPerson: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  gstin: z.string().regex(gstinRegex, 'Invalid GSTIN').optional(),
  phone: z.string().optional(),
  email: z.string().email('Invalid email').optional(),
  creditLimit: z.number().nonnegative('Credit limit must be >= 0').optional(),
  billingMode: z.enum(['BILL_WISE', 'OPEN_BALANCE']).optional(),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const setCustomerPriceSchema = z.object({
  price: z.number().nonnegative('Price must be >= 0'),
});

export const createCustomerLineInvoiceNameSchema = z.object({
  lineId: z.string().uuid('Invalid product line ID'),
  name: z.string().min(1, 'Name is required'),
});

export const updateCustomerLineInvoiceNameSchema = z.object({
  name: z.string().min(1, 'Name is required'),
});

export const customerListQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  state: z.string().trim().min(1).optional(),
});

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type SetCustomerPriceInput = z.infer<typeof setCustomerPriceSchema>;
export type CreateCustomerLineInvoiceNameInput = z.infer<typeof createCustomerLineInvoiceNameSchema>;
export type UpdateCustomerLineInvoiceNameInput = z.infer<typeof updateCustomerLineInvoiceNameSchema>;
