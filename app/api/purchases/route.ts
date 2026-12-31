import { NextRequest } from 'next/server';
import { purchaseController } from '@/controllers/purchase.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const GET = asyncHandler((req: NextRequest) => purchaseController.getAll(req));

export const POST = asyncHandler((req: NextRequest) => purchaseController.create(req));
