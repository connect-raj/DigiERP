import { z } from 'zod';
import { PaymentStatus } from '@prisma/client';

export const purchaseCreateSchema = z.object({
  vendorId: z.string().uuid(),
  vendorInvoiceNo: z.string().min(1),
  date: z.string().datetime(),
  expectedDeliveryDate: z.string().datetime().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().positive(),
        unitPrice: z.number().nonnegative(),
      })
    )
    .min(1),
});

export const purchaseListQuerySchema = z.object({
  vendorId: z.string().optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  isCancelled: z.enum(['true', 'false']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().optional(),
});

export const purchasePaymentSchema = z.object({
  amount: z.number().positive(),
  mode: z.enum(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'UPI', 'OTHER']),
  date: z.string().datetime(),
  reference: z.string().optional(),
});

export const purchaseReceiveSchema = z.object({
  receivedDate: z.string().datetime(),
});

export type CreatePurchaseInput = z.infer<typeof purchaseCreateSchema>;
export type PurchaseListQueryInput = z.infer<typeof purchaseListQuerySchema>;
export type RecordPurchasePaymentInput = z.infer<typeof purchasePaymentSchema>;
export type ReceivePurchaseInput = z.infer<typeof purchaseReceiveSchema>;
