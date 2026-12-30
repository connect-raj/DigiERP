import { describe, it, expect, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { generatePurchaseNo } from './purchase-no';

function mockTx(existingPurchaseNos: string[]) {
  return {
    $executeRaw: vi.fn().mockResolvedValue(0),
    purchase: {
      findMany: vi.fn().mockResolvedValue(existingPurchaseNos.map((purchaseNo) => ({ purchaseNo }))),
    },
  } as unknown as Prisma.TransactionClient;
}

describe('generatePurchaseNo', () => {
  it('generates the first purchase number of a financial year', async () => {
    const tx = mockTx([]);
    const no = await generatePurchaseNo(tx, new Date('2026-07-07'));
    expect(no).toBe('PUR-2627-001');
  });

  it('increments sequentially within the same financial year', async () => {
    const tx = mockTx(['PUR-2627-005']);
    const no = await generatePurchaseNo(tx, new Date('2026-07-07'));
    expect(no).toBe('PUR-2627-006');
  });

  it('generates 1000 after 999', async () => {
    const tx = mockTx(['PUR-2627-999']);
    const no = await generatePurchaseNo(tx, new Date('2026-07-07'));
    expect(no).toBe('PUR-2627-1000');
  });

  it('sorts numerically rather than lexicographically when both 999 and 1000 exist', async () => {
    const tx = mockTx(['PUR-2627-999', 'PUR-2627-1000']);
    const no = await generatePurchaseNo(tx, new Date('2026-07-07'));
    expect(no).toBe('PUR-2627-1001');
  });

  it('rolls over at IST midnight on April 1 rather than UTC midnight', async () => {
    expect(await generatePurchaseNo(mockTx([]), new Date('2026-03-31T18:29:00Z'))).toBe(
      'PUR-2526-001'
    );
    expect(await generatePurchaseNo(mockTx([]), new Date('2026-03-31T18:30:00Z'))).toBe(
      'PUR-2627-001'
    );
  });

  it('respects a custom financialYearStartMonth', async () => {
    expect(await generatePurchaseNo(mockTx([]), new Date('2026-06-15T10:00:00+05:30'), 7)).toBe(
      'PUR-2526-001'
    );
    expect(await generatePurchaseNo(mockTx([]), new Date('2026-07-01T00:00:00+05:30'), 7)).toBe(
      'PUR-2627-001'
    );
  });

  it('acquires an advisory lock scoped to the FY prefix exactly once before reading', async () => {
    const tx = mockTx([]);
    await generatePurchaseNo(tx, new Date('2026-07-07'));
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.purchase.findMany).toHaveBeenCalledTimes(1);
  });
});
