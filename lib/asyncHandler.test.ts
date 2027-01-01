import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { asyncHandler } from './asyncHandler';
import { BadRequestError } from './errors';

describe('asyncHandler', () => {
  it('returns status, code, message, and details for AppError instances', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = asyncHandler(async () => {
      throw new BadRequestError('Invalid input', 'VALIDATION_ERROR', { field: 'gstin' });
    });

    const res = await handler(new NextRequest('http://localhost/api/auth/test'));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        details: { field: 'gstin' },
      },
    });
  });

  it('hides raw error messages behind a generic message for unexpected errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = asyncHandler(async () => {
      throw new Error('SELECT * FROM "Customer" WHERE secret_column = ...');
    });

    const res = await handler(new NextRequest('http://localhost/api/auth/test'));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal Server Error',
      },
    });
  });
});
