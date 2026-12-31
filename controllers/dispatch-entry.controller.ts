import { NextRequest, NextResponse } from 'next/server';
import { DocStatus } from '@prisma/client';
import { dispatchEntryService } from '@/services/dispatch-entry.service';
import { settingsService } from '@/services/settings.service';
import { createDispatchEntrySchema } from '@/validations/dispatch-entry';
import { successResponse, paginatedResponse, BadRequestError, AppError } from '@/lib/errors';
import { serializeDecimals } from '@/lib/serialize';
import { parsePagination } from '@/lib/pagination';
import { renderDispatchSlipPdf } from '@/lib/dispatch-slip-pdf';

export class DispatchEntryController {
  async getAll(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const customerId = searchParams.get('customerId') ?? undefined;
    const statusParam = searchParams.get('status');
    const isCancelledParam = searchParams.get('isCancelled');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const search = searchParams.get('search') ?? undefined;
    const { page, limit, skip, take } = parsePagination(searchParams);

    const { data, total } = await dispatchEntryService.getAll({
      customerId,
      status: statusParam ? (statusParam as DocStatus) : undefined,
      isCancelled: isCancelledParam !== null ? isCancelledParam === 'true' : false,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      search,
      skip,
      take,
    });

    const formatted = data.map((entry) => {
      const { _count, ...rest } = entry;
      return { ...rest, itemCount: _count.items };
    });

    return paginatedResponse(formatted, { page, limit, total });
  }

  async getById(_req: NextRequest, id: string) {
    const dispatchEntry = await dispatchEntryService.getById(id);
    const { items, customer, invoice, stockTxns, ...rest } = dispatchEntry;

    const response = {
      ...rest,
      customer: {
        id: customer.id,
        firmName: customer.firmName,
        state: customer.state,
        gstin: customer.gstin,
      },
      items: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        lineName: item.product.line.name,
        quantity: item.quantity,
        price: item.price,
        lineTotal: item.lineTotal,
      })),
      invoice: invoice
        ? {
            id: invoice.id,
            invoiceNo: invoice.invoiceNo,
            date: invoice.date,
            paymentStatus: invoice.paymentStatus,
          }
        : null,
      stockTransactions: stockTxns.map((txn) => ({
        id: txn.id,
        productId: txn.productId,
        productName: txn.product.name,
        changeQty: txn.changeQty,
        stockBefore: txn.stockBefore,
        stockAfter: txn.stockAfter,
        reason: txn.reason,
        createdAt: txn.createdAt,
      })),
    };

    return successResponse(response);
  }

  async getSlipPdf(_req: NextRequest, id: string) {
    const [dispatchEntry, settings] = await Promise.all([
      dispatchEntryService.getById(id),
      settingsService.get(),
    ]);

    if (!settings) {
      throw new AppError(500, 'Company settings are not configured', 'SETTINGS_NOT_CONFIGURED');
    }

    const snapshot = {
      company: {
        name: settings.companyName,
        address: settings.companyAddress,
        state: settings.companyState,
        gstin: settings.companyGstin,
        pan: settings.companyPan,
      },
      customer: {
        firmName: dispatchEntry.customer.firmName,
        state: dispatchEntry.customer.state,
        gstin: dispatchEntry.customer.gstin,
      },
      dispatch: {
        challanNo: dispatchEntry.challanNo,
        date: dispatchEntry.date.toISOString(),
        place: dispatchEntry.place,
        transport: dispatchEntry.transport ?? null,
        transportAmount: Number(dispatchEntry.transportAmount ?? 0),
      },
      items: dispatchEntry.items.map((item) => ({
        productName: item.product.name,
        quantity: Number(item.quantity),
        price: Number(item.price),
        lineTotal: Number(item.lineTotal),
      })),
      totalAmount: Number(dispatchEntry.totalAmount),
    };

    const pdfBuffer = await renderDispatchSlipPdf(snapshot);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="challan-${dispatchEntry.challanNo}.pdf"`,
      },
    });
  }

  async create(req: NextRequest) {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new BadRequestError('Invalid JSON body');
    }

    const validated = createDispatchEntrySchema.safeParse(body);
    if (!validated.success) {
      throw new BadRequestError(validated.error.issues[0]?.message ?? 'Validation error');
    }

    const { dispatchEntry, warning } = await dispatchEntryService.create(validated.data);

    if (warning) {
      return NextResponse.json(
        { success: true, data: serializeDecimals(dispatchEntry), warning },
        { status: 201 }
      );
    }
    return successResponse(dispatchEntry, 201);
  }

  async cancel(_req: NextRequest, id: string) {
    const stockRestored = await dispatchEntryService.cancel(id);
    return NextResponse.json({ success: true, stockRestored }, { status: 200 });
  }
}

export const dispatchEntryController = new DispatchEntryController();
