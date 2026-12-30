import { getIstDateParts } from './period';

/**
 * Computes the 4-digit financial year code (e.g. "2627") in IST.
 * financialYearStartMonth is 1-indexed (April = 4), matching Settings.financialYearStart
 * and getPeriodRange.
 */
export function getFinancialYearCode(date: Date, financialYearStartMonth: number = 4): string {
  const { year, month } = getIstDateParts(date);
  const startYear = month >= financialYearStartMonth - 1 ? year : year - 1;
  return `${String(startYear).slice(-2)}${String(startYear + 1).slice(-2)}`;
}
