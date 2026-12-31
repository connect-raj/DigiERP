import { Prisma } from '@prisma/client';

function isPlainObject(value: object): value is Record<string, unknown> {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively converts Prisma Decimal instances to plain numbers without mutating
 * the input. Dates, primitives, null/undefined, and other class instances pass through.
 */
export function serializeDecimals<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Prisma.Decimal.isDecimal(value)) {
    return value.toNumber() as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeDecimals(item)) as T;
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const result: Record<string, unknown> =
    Object.getPrototypeOf(value) === null ? Object.create(null) : {};
  for (const [key, entry] of Object.entries(value)) {
    result[key] = serializeDecimals(entry);
  }
  return result as T;
}
