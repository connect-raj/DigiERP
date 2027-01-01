import prisma from '@/lib/prisma';
import { PaymentMode, PaymentStatus, Prisma } from '@prisma/client';

export interface CreatePurchaseItemData {
  productId: string;
  quantity: number;
  unitPrice: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

export interface CreatePurchaseData {
  purchaseNo: string;
  vendorId: string;
  vendorInvoiceNo: string;
  date: Date;
  expectedDeliveryDate?: Date;
  totalAmount: number;
  totalGst: number;
  items: CreatePurchaseItemData[];
}

export interface CreateStockTransactionData {
  productId: string;
  changeQty: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  purchaseId: string;
}

export interface CreateVendorPaymentData {
  vendorId: string;
  purchaseId: string;
  amount: number;
  mode: PaymentMode;
  reference?: string;
  date: Date;
}

export class PurchaseRepository {
  async transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }

  async findAll(params: { where: Prisma.PurchaseWhereInput; skip: number; take: number }) {
    const { where, skip, take } = params;

    const [purchases, total, statsRows] = await Promise.all([
      prisma.purchase.findMany({
        where,
        include: {
          vendor: {
            select: { id: true, name: true },
          },
          _count: {
            select: { items: true },
          },
        },
        orderBy: {
          date: 'desc',
        },
        skip,
        take,
      }),
      prisma.purchase.count({ where }),
      // Narrow, unbounded query over the same filters — powers the stat tiles without paging.
      prisma.purchase.findMany({
        where,
        select: {
          totalAmount: true,
          paidAmount: true,
          vendorId: true,
          expectedDeliveryDate: true,
          receivedDate: true,
        },
      }),
    ]);

    return { purchases, total, statsRows };
  }

  async findById(id: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? prisma;
    return client.purchase.findUnique({ where: { id } });
  }

  async findByIdWithItems(id: string) {
    return prisma.purchase.findUnique({
      where: { id },
      include: { items: true },
    });
  }

  async findByIdWithDetails(id: string) {
    return prisma.purchase.findUnique({
      where: { id },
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
  }

  async findVendorById(id: string) {
    return prisma.vendor.findUnique({ where: { id } });
  }

  async findProductsByIdsWithTaxClass(ids: string[]) {
    return prisma.product.findMany({
      where: { id: { in: ids } },
      include: { taxClass: true, line: { include: { taxClass: true } } },
    });
  }

  async findProductsByIds(ids: string[]) {
    return prisma.product.findMany({
      where: { id: { in: ids } },
    });
  }

  async create(tx: Prisma.TransactionClient, data: CreatePurchaseData) {
    const { items, ...purchaseData } = data;
    return tx.purchase.create({
      data: {
        ...purchaseData,
        items: {
          create: items,
        },
      },
      include: {
        items: true,
        vendor: true,
      },
    });
  }

  async incrementProductStock(tx: Prisma.TransactionClient, productId: string, quantity: number) {
    return tx.product.update({
      where: { id: productId },
      data: { currentStock: { increment: quantity } },
      select: { currentStock: true },
    });
  }

  async markCancelled(tx: Prisma.TransactionClient, id: string) {
    return tx.purchase.updateMany({
      where: { id, isCancelled: false },
      data: { isCancelled: true },
    });
  }

  async decrementProductStockIfAvailable(
    tx: Prisma.TransactionClient,
    productId: string,
    quantity: number
  ) {
    return tx.product.updateMany({
      where: { id: productId, currentStock: { gte: quantity } },
      data: { currentStock: { decrement: quantity } },
    });
  }

  async findProductStockOrThrow(tx: Prisma.TransactionClient, productId: string) {
    return tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: { currentStock: true },
    });
  }

  async createStockTransactions(
    tx: Prisma.TransactionClient,
    data: CreateStockTransactionData[]
  ) {
    return tx.stockTransaction.createMany({ data });
  }

  async findPaymentsByPurchaseId(purchaseId: string) {
    return prisma.vendorPayment.findMany({
      where: { purchaseId },
      include: {
        recordedBy: {
          select: { id: true, username: true },
        },
      },
      orderBy: { date: 'desc' },
    });
  }

  async createVendorPayment(tx: Prisma.TransactionClient, data: CreateVendorPaymentData) {
    return tx.vendorPayment.create({
      data: {
        vendorId: data.vendorId,
        purchaseId: data.purchaseId,
        amount: data.amount,
        mode: data.mode,
        reference: data.reference,
        date: data.date,
      },
    });
  }

  async updatePaymentStatus(
    tx: Prisma.TransactionClient,
    id: string,
    paidAmount: number,
    paymentStatus: PaymentStatus
  ) {
    return tx.purchase.update({
      where: { id },
      data: {
        paidAmount,
        paymentStatus,
      },
      select: {
        paidAmount: true,
        paymentStatus: true,
      },
    });
  }

  async markReceived(id: string, receivedDate: Date) {
    return prisma.purchase.update({
      where: { id },
      data: {
        receivedDate,
      },
    });
  }
}

export const purchaseRepository = new PurchaseRepository();
