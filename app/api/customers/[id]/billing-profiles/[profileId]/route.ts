import { NextRequest } from 'next/server';
import { customerController } from '@/controllers/customer.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const PUT = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; profileId: string }> }) => {
    const { id, profileId } = await params;
    return customerController.updateBillingProfile(req, id, profileId);
  }
);

export const PATCH = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; profileId: string }> }) => {
    const { id, profileId } = await params;
    return customerController.updateBillingProfile(req, id, profileId);
  }
);

export const DELETE = asyncHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; profileId: string }> }) => {
    const { id, profileId } = await params;
    return customerController.deleteBillingProfile(req, id, profileId);
  }
);
