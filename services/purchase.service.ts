import { PaymentStatus, Prisma } from '@prisma/client';
import { purchaseRepository } from '@/repositories/purchase.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { BadRequestError, NotFoundError } from '@/lib/errors';
import { generatePurchaseNo } from '@/lib/purchase-no';
import { determineGstType } from '@/lib/gst';
import { getEffectiveTaxClass, assertHasHsnCode } from '@/lib/tax-class';
import type {
  CreatePurchaseInput,
  PurchaseListQueryInput,
  ReceivePurchaseInput,
  RecordPurchasePaymentInput,
} from '@/validations/purchase';

export interface GetAllPurchasesParams extends PurchaseListQueryInput {
  skip: number;
  take: number;
}

export class PurchaseService {
  async getAll(params: GetAllPurchasesParams) {
    const where: Prisma.PurchaseWhereInput = {};
    if (params.vendorId) where.vendorId = params.vendorId;
    if (params.paymentStatus) where.paymentStatus = params.paymentStatus;
    if (params.isCancelled !== undefined) where.isCancelled = params.isCancelled === 'true';

    if (params.from || params.to) {
      where.date = {};
      if (params.from) where.date.gte = new Date(params.from);
      if (params.to) where.date.lte = new Date(params.to);
    }

    if (params.search) {
      where.OR = [
        { purchaseNo: { contains: params.search, mode: 'insensitive' } },
        { vendorInvoiceNo: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const { purchases, total, statsRows } = await purchaseRepository.findAll({
      where,
      skip: params.skip,
      take: params.take,
    });

    const formattedPurchases = purchases.map((p) => ({
      ...p,
      itemCount: p._count.items,
    }));

    const totalValue = statsRows.reduce((acc, p) => acc + Number(p.totalAmount), 0);
    const pendingPayments = statsRows.reduce(
      (acc, p) => acc + (Number(p.totalAmount) - Number(p.paidAmount)),
      0
    );
    const activeVendors = new Set(statsRows.map((p) => p.vendorId)).size;
    const totalExpected = statsRows.filter((p) => p.expectedDeliveryDate).length;
    const fulfilled = statsRows.filter(
      (p) => p.expectedDeliveryDate && p.receivedDate && p.receivedDate <= p.expectedDeliveryDate
    ).length;
    const procurementHealth = totalExpected > 0 ? Math.round((fulfilled / totalExpected) * 100) : null;

    return {
      data: formattedPurchases,
      total,
      summary: { totalValue, pendingPayments, activeVendors, procurementHealth },
    };
  }

  async getById(id: string) {
    const purchase = await purchaseRepository.findByIdWithDetails(id);

    if (!purchase) {
      throw new NotFoundError('Purchase not found');
    }

    const formattedStockTxns = purchase.stockTxns.map((txn) => ({
      productId: txn.productId,
      productName: txn.product.name,
      changeQty: txn.changeQty,
      stockBefore: txn.stockBefore,
      stockAfter: txn.stockAfter,
      reason: txn.reason,
      createdAt: txn.createdAt,
    }));

    const formattedItems = purchase.items.map((item) => {
      const effectiveTaxClass = getEffectiveTaxClass(item.product);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { taxClassId, taxClass: _taxClass, line: _line, ...restProduct } = item.product;
      return {
        ...item,
        product: {
          ...restProduct,
          taxClass: {
            name: effectiveTaxClass.name,
            hsnCode: effectiveTaxClass.hsnCode,
            gstRate: effectiveTaxClass.gstRate,
            isOverride: taxClassId !== null,
          },
        },
      };
    });

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { stockTxns: _, items: _items, ...restPurchase } = purchase;
    return {
      ...restPurchase,
      items: formattedItems,
      stockTransactions: formattedStockTxns,
    };
  }

  async create(data: CreatePurchaseInput) {
    const vendor = await purchaseRepository.findVendorById(data.vendorId);
    if (!vendor) {
      throw new NotFoundError('Vendor not found');
    }

    const settings = await settingsRepository.find();
    if (!settings) {
      throw new BadRequestError('Company settings are not configured', 'SETTINGS_NOT_CONFIGURED');
    }

    const uniqueProductIds = [...new Set(data.items.map((item) => item.productId))];
    const products = await purchaseRepository.findProductsByIdsWithTaxClass(uniqueProductIds);

    if (products.length !== uniqueProductIds.length) {
      throw new BadRequestError('One or more products not found');
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    const gstType = determineGstType(settings.companyState, vendor.state);

    let totalAmount = 0;
    let totalGst = 0;

    const purchaseItemsData = data.items.map((item) => {
      const product = productMap.get(item.productId)!;
      const effectiveTaxClass = getEffectiveTaxClass(product);
      assertHasHsnCode(effectiveTaxClass, product.name);
      const gstRate = Number(effectiveTaxClass.gstRate);
      const qty = item.quantity;
      const price = item.unitPrice;
      const itemBaseTotal = qty * price;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (gstType === 'CGST_SGST') {
        cgst = (itemBaseTotal * (gstRate / 2)) / 100;
        sgst = (itemBaseTotal * (gstRate / 2)) / 100;
      } else {
        igst = (itemBaseTotal * gstRate) / 100;
      }

      const lineGst = cgst + sgst + igst;
      const lineTotal = itemBaseTotal + lineGst;

      totalGst += lineGst;
      totalAmount += lineTotal;

      return {
        productId: item.productId,
        quantity: qty,
        unitPrice: price,
        cgst,
        sgst,
        igst,
        lineTotal,
      };
    });

    const purchaseDate = new Date(data.date);

    return purchaseRepository.transaction(async (tx: Prisma.TransactionClient) => {
      const purchaseNo = await generatePurchaseNo(tx, purchaseDate, settings.financialYearStart);

      const purchase = await purchaseRepository.create(tx, {
        purchaseNo,
        vendorId: data.vendorId,
        vendorInvoiceNo: data.vendorInvoiceNo,
        date: purchaseDate,
        expectedDeliveryDate: data.expectedDeliveryDate
          ? new Date(data.expectedDeliveryDate)
          : undefined,
        totalAmount,
        totalGst,
        items: purchaseItemsData,
      });

      const stockTxnData = [];
      for (const item of data.items) {
        const updated = await purchaseRepository.incrementProductStock(
          tx,
          item.productId,
          item.quantity
        );
        const stockAfter = Number(updated.currentStock);
        const stockBefore = Number((stockAfter - item.quantity).toFixed(3));

        stockTxnData.push({
          productId: item.productId,
          changeQty: item.quantity,
          stockBefore,
          stockAfter,
          reason: 'PURCHASE',
          purchaseId: purchase.id,
        });
      }

      await purchaseRepository.createStockTransactions(tx, stockTxnData);

      return purchase;
    });
  }

  async cancel(id: string) {
    const purchase = await purchaseRepository.findByIdWithItems(id);

    if (!purchase) {
      throw new NotFoundError('Purchase not found');
    }

    if (purchase.isCancelled) {
      throw new BadRequestError('PURCHASE_ALREADY_CANCELLED');
    }

    const productIds = purchase.items.map((i) => i.productId);
    const products = await purchaseRepository.findProductsByIds(productIds);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const reversedItems: { item: (typeof purchase.items)[0]; product: (typeof products)[0] }[] = [];

    for (const item of purchase.items) {
      const product = productMap.get(item.productId)!;
      const currentStock = Number(product.currentStock);
      const itemQty = Number(item.quantity);
      if (currentStock - itemQty < 0) {
        throw new BadRequestError('INSUFFICIENT_STOCK_FOR_CANCELLATION');
      }
      reversedItems.push({ item, product });
    }

    return purchaseRepository.transaction(async (tx: Prisma.TransactionClient) => {
      const cancelled = await purchaseRepository.markCancelled(tx, id);
      if (cancelled.count === 0) {
        throw new BadRequestError('PURCHASE_ALREADY_CANCELLED');
      }

      const stockReversed = [];
      const stockTxnData = [];

      for (const { item, product } of reversedItems) {
        const itemQty = Number(item.quantity);

        const decremented = await purchaseRepository.decrementProductStockIfAvailable(
          tx,
          product.id,
          itemQty
        );
        if (decremented.count === 0) {
          throw new BadRequestError('INSUFFICIENT_STOCK_FOR_CANCELLATION');
        }

        const updated = await purchaseRepository.findProductStockOrThrow(tx, product.id);
        const stockAfter = Number(updated.currentStock);
        const stockBefore = Number((stockAfter + itemQty).toFixed(3));

        stockTxnData.push({
          productId: product.id,
          changeQty: -itemQty,
          stockBefore,
          stockAfter,
          reason: 'PURCHASE_CANCELLED',
          purchaseId: purchase.id,
        });

        stockReversed.push({ productId: product.id, qty: itemQty });
      }

      await purchaseRepository.createStockTransactions(tx, stockTxnData);

      return { success: true, stockReversed };
    });
  }

  async getPayments(id: string) {
    const purchase = await purchaseRepository.findById(id);

    if (!purchase) {
      throw new NotFoundError('Purchase not found');
    }

    return purchaseRepository.findPaymentsByPurchaseId(id);
  }

  async recordPayment(id: string, data: RecordPurchasePaymentInput) {
    const purchase = await purchaseRepository.findById(id);

    if (!purchase) {
      throw new NotFoundError('Purchase not found');
    }

    if (purchase.isCancelled) {
      throw new BadRequestError('PURCHASE_IS_CANCELLED');
    }

    return purchaseRepository.transaction(async (tx: Prisma.TransactionClient) => {
      const currentPurchase = await purchaseRepository.findById(purchase.id, tx);

      const amount = Number(data.amount);
      const paidAmount = Number(currentPurchase!.paidAmount);
      const totalAmount = Number(currentPurchase!.totalAmount);

      if (paidAmount + amount > totalAmount) {
        throw new BadRequestError('PAYMENT_EXCEEDS_TOTAL');
      }

      const payment = await purchaseRepository.createVendorPayment(tx, {
        vendorId: purchase.vendorId,
        purchaseId: purchase.id,
        amount,
        mode: data.mode,
        reference: data.reference,
        date: new Date(data.date),
      });

      const newPaidAmount = paidAmount + amount;
      let paymentStatus: PaymentStatus = PaymentStatus.UNPAID;
      if (newPaidAmount >= totalAmount) {
        paymentStatus = PaymentStatus.PAID;
      } else if (newPaidAmount > 0) {
        paymentStatus = PaymentStatus.PARTIAL;
      }

      const updatedPurchase = await purchaseRepository.updatePaymentStatus(
        tx,
        purchase.id,
        newPaidAmount,
        paymentStatus
      );

      return {
        payment,
        purchase: updatedPurchase,
      };
    });
  }

  async receive(id: string, data: ReceivePurchaseInput) {
    const purchase = await purchaseRepository.findById(id);

    if (!purchase) {
      throw new NotFoundError('Purchase not found');
    }

    if (purchase.isCancelled) {
      throw new BadRequestError('Cannot receive a cancelled purchase');
    }

    return purchaseRepository.markReceived(id, new Date(data.receivedDate));
  }
}

export const purchaseService = new PurchaseService();
