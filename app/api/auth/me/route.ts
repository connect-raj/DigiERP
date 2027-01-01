import type { NextRequest } from 'next/server';
import { authController } from '@/controllers/auth.controller';
import { asyncHandler } from '@/lib/asyncHandler';

export const GET = asyncHandler((req: NextRequest) => authController.me(req));
