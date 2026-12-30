import { Prisma } from '@prisma/client';
import { getFinancialYearCode } from './financial-year';

export async function generatePurchaseNo(
  tx: Prisma.TransactionClient,
  purchaseDate: Date,
  financialYearStartMonth: number = 4
): Promise<string> {
  const fyString = getFinancialYearCode(purchaseDate, financialYearStartMonth);
  const prefix = `PUR-${fyString}-`;

  // Serialize concurrent purchase creation within the same financial year — without this,
  // two transactions could both read the same latest purchase and generate duplicates.
  // $executeRaw (not $queryRaw) because pg_advisory_xact_lock returns void, which
  // Prisma cannot deserialize as a query result.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;

  const existingPurchases = await tx.purchase.findMany({
    where: {
      purchaseNo: {
        startsWith: prefix,
      },
    },
    select: {
      purchaseNo: true,
    },
  });

  let maxNumber = 0;
  for (const row of existingPurchases) {
    const parts = row.purchaseNo.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (Number.isFinite(parsed) && parsed > maxNumber) {
      maxNumber = parsed;
    }
  }

  const nextNumber = maxNumber + 1;
  const paddedNumber = nextNumber.toString().padStart(3, '0');
  return `${prefix}${paddedNumber}`;
}
