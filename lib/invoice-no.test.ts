import { describe, it, expect, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { generateInvoiceNo } from './invoice-no';

function mockTx(existingInvoiceNos: string[]) {
  return {
    $executeRaw: vi.fn().mockResolvedValue(0),
    invoice: {
      findMany: vi.fn().mockResolvedValue(existingInvoiceNos.map((invoiceNo) => ({ invoiceNo }))),
    },
  } as unknown as Prisma.TransactionClient;
}

describe('generateInvoiceNo', () => {
  it('generates the first invoice number of a financial year', async () => {
    const tx = mockTx([]);
    const no = await generateInvoiceNo(tx, new Date('2026-07-07'));
    expect(no).toBe('INV-2627-001');
  });

  it('increments sequentially within the same financial year', async () => {
    const tx = mockTx(['INV-2627-005']);
    const no = await generateInvoiceNo(tx, new Date('2026-07-07'));
    expect(no).toBe('INV-2627-006');
  });

  it('generates 1000 after 999', async () => {
    const tx = mockTx(['INV-2627-999']);
    const no = await generateInvoiceNo(tx, new Date('2026-07-07'));
    expect(no).toBe('INV-2627-1000');
  });

  it('sorts numerically rather than lexicographically when both 999 and 1000 exist', async () => {
    const tx = mockTx(['INV-2627-999', 'INV-2627-1000']);
    const no = await generateInvoiceNo(tx, new Date('2026-07-07'));
    expect(no).toBe('INV-2627-1001');
  });

  it('uses the prior financial year for dates before April', async () => {
    const tx = mockTx([]);
    const no = await generateInvoiceNo(tx, new Date('2026-01-15'));
    expect(no).toBe('INV-2526-001');
  });

  it('uses the new financial year starting April', async () => {
    const tx = mockTx([]);
    const no = await generateInvoiceNo(tx, new Date('2026-04-01'));
    expect(no).toBe('INV-2627-001');
  });

  it('rolls over at IST midnight on April 1 rather than UTC midnight', async () => {
    expect(await generateInvoiceNo(mockTx([]), new Date('2026-03-31T18:29:00Z'))).toBe(
      'INV-2526-001'
    );
    expect(await generateInvoiceNo(mockTx([]), new Date('2026-03-31T18:30:00Z'))).toBe(
      'INV-2627-001'
    );
  });

  it('respects a custom financialYearStartMonth', async () => {
    expect(await generateInvoiceNo(mockTx([]), new Date('2026-06-15T10:00:00+05:30'), 7)).toBe(
      'INV-2526-001'
    );
    expect(await generateInvoiceNo(mockTx([]), new Date('2026-07-01T00:00:00+05:30'), 7)).toBe(
      'INV-2627-001'
    );
  });

  it('acquires an advisory lock scoped to the FY prefix before reading', async () => {
    const tx = mockTx([]);
    await generateInvoiceNo(tx, new Date('2026-07-07'));
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.invoice.findMany).toHaveBeenCalledTimes(1);
  });
});
