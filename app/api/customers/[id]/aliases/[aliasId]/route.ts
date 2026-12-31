import { NextRequest } from 'next/server';
import { customerController } from '@/controllers/customer.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const DELETE = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; aliasId: string }> }) => {
    const { id, aliasId } = await params;
    return customerController.deleteAlias(req, id, aliasId);
  }
);
