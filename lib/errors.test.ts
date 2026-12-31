import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  InternalServerError,
  successResponse,
  paginatedResponse,
} from './errors';

describe('AppError classes', () => {
  it('should instantiate base AppError with status code and message', () => {
    const err = new AppError(418, 'I am a teapot');
    expect(err.statusCode).toBe(418);
    expect(err.message).toBe('I am a teapot');
    expect(err.name).toBe('AppError');
  });

  it('should instantiate BadRequestError with default or custom message', () => {
    const errDefault = new BadRequestError();
    expect(errDefault.statusCode).toBe(400);
    expect(errDefault.message).toBe('Bad Request');

    const errCustom = new BadRequestError('Custom bad request');
    expect(errCustom.message).toBe('Custom bad request');
  });

  it('should instantiate UnauthorizedError', () => {
    const err = new UnauthorizedError('Custom unauth');
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Custom unauth');
  });

  it('should instantiate ForbiddenError', () => {
    const err = new ForbiddenError('Custom forbid');
    expect(err.statusCode).toBe(403);
    expect(err.message).toBe('Custom forbid');
  });

  it('should instantiate NotFoundError', () => {
    const err = new NotFoundError('Custom notfound');
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('Custom notfound');
  });

  it('should instantiate InternalServerError', () => {
    const err = new InternalServerError('Custom internal');
    expect(err.statusCode).toBe(500);
    expect(err.message).toBe('Custom internal');
  });
});

describe('response helpers Decimal serialization', () => {
  it('serializes Decimal fields to numbers in successResponse', async () => {
    const res = successResponse(
      {
        price: new Prisma.Decimal('1234.50'),
        nested: { qty: new Prisma.Decimal('2.375') },
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
      },
      201
    );
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(typeof body.data.price).toBe('number');
    expect(body.data.price).toBe(1234.5);
    expect(typeof body.data.nested.qty).toBe('number');
    expect(body.data.nested.qty).toBe(2.375);
    expect(body.data.createdAt).toBe('2026-07-01T00:00:00.000Z');
  });

  it('serializes Decimal fields in data and extra summary/meta in paginatedResponse', async () => {
    const res = paginatedResponse(
      [{ id: '1', totalAmount: new Prisma.Decimal('500.25') }],
      { page: 1, limit: 20, total: 1 },
      {
        summary: {
          totalInvoiced: new Prisma.Decimal('500.25'),
          outstanding: new Prisma.Decimal('100.50'),
        },
        meta: {
          gstRate: new Prisma.Decimal('18.00'),
        },
      }
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.pagination).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect(typeof body.data[0].totalAmount).toBe('number');
    expect(body.data[0].totalAmount).toBe(500.25);
    expect(typeof body.summary.totalInvoiced).toBe('number');
    expect(body.summary.totalInvoiced).toBe(500.25);
    expect(typeof body.summary.outstanding).toBe('number');
    expect(body.summary.outstanding).toBe(100.5);
    expect(typeof body.meta.gstRate).toBe('number');
    expect(body.meta.gstRate).toBe(18);
  });
});
