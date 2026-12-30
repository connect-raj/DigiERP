import { Prisma } from '@prisma/client';
import { getFinancialYearCode } from './financial-year';

export async function generateInvoiceNo(
  tx: Prisma.TransactionClient,
  invoiceDate: Date,
  financialYearStartMonth: number = 4
): Promise<string> {
  const fyString = getFinancialYearCode(invoiceDate, financialYearStartMonth);
  const prefix = `INV-${fyString}-`;

  // Serialize concurrent invoice creation within the same financial year — without this,
  // two transactions could both read "no invoices yet" and both generate 001.
  // $executeRaw (not $queryRaw) because pg_advisory_xact_lock returns void, which
  // Prisma cannot deserialize as a query result.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;

  const existingInvoices = await tx.invoice.findMany({
    where: { invoiceNo: { startsWith: prefix } },
    select: { invoiceNo: true },
  });

  let maxNumber = 0;
  for (const row of existingInvoices) {
    if (!row.invoiceNo) continue;
    const parts = row.invoiceNo.split('-');
    const parsed = parseInt(parts[parts.length - 1], 10);
    if (Number.isFinite(parsed) && parsed > maxNumber) {
      maxNumber = parsed;
    }
  }

  const nextNumber = maxNumber + 1;
  const paddedNumber = nextNumber.toString().padStart(3, '0');
  return `${prefix}${paddedNumber}`;
}
