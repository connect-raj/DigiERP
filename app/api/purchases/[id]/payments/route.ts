import { NextRequest } from 'next/server';
import { purchaseController } from '@/controllers/purchase.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const GET = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    return purchaseController.getPayments(req, id);
  }
);

export const POST = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    return purchaseController.recordPayment(req, id);
  }
);
