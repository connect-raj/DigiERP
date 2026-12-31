import { NextRequest } from 'next/server';
import { purchaseService } from '@/services/purchase.service';
import {
  purchaseCreateSchema,
  purchaseListQuerySchema,
  purchasePaymentSchema,
  purchaseReceiveSchema,
} from '@/validations/purchase';
import { successResponse, paginatedResponse, BadRequestError } from '@/lib/errors';
import { parsePagination } from '@/lib/pagination';

async function parseJsonBody(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new BadRequestError('Invalid JSON body');
  }
}

export class PurchaseController {
  async getAll(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const rawQuery = {
      vendorId: searchParams.get('vendorId') ?? undefined,
      paymentStatus: searchParams.get('paymentStatus') ?? undefined,
      isCancelled: searchParams.get('isCancelled') ?? undefined,
      from: searchParams.get('from') ?? undefined,
      to: searchParams.get('to') ?? undefined,
      search: searchParams.get('search') ?? undefined,
    };

    const parsed = purchaseListQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestError('Invalid query parameters');
    }

    const { page, limit, skip, take } = parsePagination(searchParams);
    const { data, total, summary } = await purchaseService.getAll({
      ...parsed.data,
      skip,
      take,
    });

    return paginatedResponse(data, { page, limit, total }, { summary });
  }

  async create(req: NextRequest) {
    const body = await parseJsonBody(req);
    const parsed = purchaseCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError('Invalid request body');
    }

    const purchase = await purchaseService.create(parsed.data);
    return successResponse(purchase, 201);
  }

  async getById(_req: NextRequest, id: string) {
    const purchase = await purchaseService.getById(id);
    return successResponse(purchase);
  }

  async cancel(_req: NextRequest, id: string) {
    const result = await purchaseService.cancel(id);
    return successResponse(result);
  }

  async getPayments(_req: NextRequest, id: string) {
    const payments = await purchaseService.getPayments(id);
    return successResponse(payments);
  }

  async recordPayment(req: NextRequest, id: string) {
    const body = await parseJsonBody(req);
    const parsed = purchasePaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError('Invalid request body');
    }

    const result = await purchaseService.recordPayment(id, parsed.data);
    return successResponse(result, 201);
  }

  async receive(req: NextRequest, id: string) {
    const body = await parseJsonBody(req);
    const parsed = purchaseReceiveSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError('Invalid request body');
    }

    const updated = await purchaseService.receive(id, parsed.data);
    return successResponse(updated);
  }
}

export const purchaseController = new PurchaseController();
