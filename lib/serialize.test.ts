import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import { serializeDecimals } from './serialize';

class CustomBox {
  constructor(public readonly value: Prisma.Decimal) {}
}

describe('serializeDecimals', () => {
  it('converts a top-level Decimal(12,2) like 1234.50 to 1234.5', () => {
    const result = serializeDecimals(new Prisma.Decimal('1234.50'));
    expect(typeof result).toBe('number');
    expect(result).toBe(1234.5);
  });

  it('round-trips a 3-decimal quantity accurately', () => {
    const qty = new Prisma.Decimal('12.345');
    const result = serializeDecimals(qty);
    expect(typeof result).toBe('number');
    expect(result).toBe(12.345);
  });

  it('recursively converts Decimals inside nested objects and arrays', () => {
    const input = {
      id: 'inv-1',
      totalAmount: new Prisma.Decimal('2360.00'),
      items: [
        {
          id: 'item-1',
          quantity: new Prisma.Decimal('2.125'),
          price: new Prisma.Decimal('1000.00'),
          tax: {
            gstRate: new Prisma.Decimal('18.00'),
          },
        },
        {
          id: 'item-2',
          quantity: new Prisma.Decimal('0.500'),
          price: new Prisma.Decimal('400.25'),
          tax: {
            gstRate: new Prisma.Decimal('5.00'),
          },
        },
      ],
    };

    const result = serializeDecimals(input);

    expect(result.totalAmount).toBe(2360);
    expect(typeof result.totalAmount).toBe('number');
    expect(result.items[0].quantity).toBe(2.125);
    expect(result.items[0].price).toBe(1000);
    expect(result.items[0].tax.gstRate).toBe(18);
    expect(result.items[1].quantity).toBe(0.5);
    expect(result.items[1].price).toBe(400.25);
    expect(result.items[1].tax.gstRate).toBe(5);
  });

  it('preserves Date instances unchanged', () => {
    const date = new Date('2026-07-15T10:30:00.000Z');
    const input = { createdAt: date, amount: new Prisma.Decimal('10.00') };

    const result = serializeDecimals(input);

    expect(result.createdAt).toBe(date);
    expect(result.createdAt instanceof Date).toBe(true);
    expect(result.amount).toBe(10);
  });

  it('preserves null, undefined, strings, numbers, booleans, and non-plain class instances', () => {
    const box = new CustomBox(new Prisma.Decimal('99.99'));
    const input = {
      n: null,
      u: undefined,
      s: '1234.50',
      num: 42,
      b: true,
      f: false,
      box,
    };

    const result = serializeDecimals(input);

    expect(result.n).toBeNull();
    expect(result.u).toBeUndefined();
    expect(result.s).toBe('1234.50');
    expect(result.num).toBe(42);
    expect(result.b).toBe(true);
    expect(result.f).toBe(false);
    expect(result.box).toBe(box);
    expect(Prisma.Decimal.isDecimal(result.box.value)).toBe(true);
  });

  it('handles null-prototype plain objects without mutating the input', () => {
    const input = Object.create(null) as Record<string, unknown>;
    input.price = new Prisma.Decimal('50.50');
    input.nested = [{ qty: new Prisma.Decimal('1.005') }];

    const result = serializeDecimals(input);

    expect(Object.getPrototypeOf(result)).toBeNull();
    expect(result.price).toBe(50.5);
    expect((result.nested as { qty: number }[])[0].qty).toBe(1.005);
    expect(Prisma.Decimal.isDecimal(input.price)).toBe(true);
    expect(Prisma.Decimal.isDecimal((input.nested as { qty: unknown }[])[0].qty)).toBe(true);
  });

  it('does not mutate the input object or nested arrays', () => {
    const originalDecimal = new Prisma.Decimal('199.95');
    const items = [{ price: originalDecimal }];
    const input = { total: originalDecimal, items };

    const result = serializeDecimals(input);

    expect(result).not.toBe(input);
    expect(result.items).not.toBe(input.items);
    expect(result.items[0]).not.toBe(input.items[0]);
    expect(Prisma.Decimal.isDecimal(input.total)).toBe(true);
    expect(Prisma.Decimal.isDecimal(input.items[0].price)).toBe(true);
    expect(result.total).toBe(199.95);
    expect(result.items[0].price).toBe(199.95);
  });
});
