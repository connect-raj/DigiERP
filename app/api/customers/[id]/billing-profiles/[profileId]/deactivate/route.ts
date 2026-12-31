import { NextRequest } from 'next/server';
import { customerController } from '@/controllers/customer.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const POST = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; profileId: string }> }) => {
    const { id, profileId } = await params;
    return customerController.deactivateBillingProfile(req, id, profileId);
  }
);
