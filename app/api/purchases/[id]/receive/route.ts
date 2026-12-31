import { NextRequest } from 'next/server';
import { purchaseController } from '@/controllers/purchase.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const PATCH = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    return purchaseController.receive(req, id);
  }
);
