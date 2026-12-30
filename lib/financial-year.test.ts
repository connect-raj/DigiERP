import { describe, it, expect } from 'vitest';
import { getFinancialYearCode } from './financial-year';

describe('getFinancialYearCode', () => {
  it('returns 2627 for July 2026 (default April FY start)', () => {
    expect(getFinancialYearCode(new Date('2026-07-07T00:00:00Z'))).toBe('2627');
  });

  it('returns 2526 for January 2026 (default April FY start)', () => {
    expect(getFinancialYearCode(new Date('2026-01-15T00:00:00Z'))).toBe('2526');
  });

  it('rolls over at IST midnight (2026-03-31T18:30:00Z is Apr 1 00:00 IST)', () => {
    expect(getFinancialYearCode(new Date('2026-03-31T18:30:00Z'))).toBe('2627');
  });

  it('stays in the prior FY one minute before IST midnight (2026-03-31T18:29:00Z)', () => {
    expect(getFinancialYearCode(new Date('2026-03-31T18:29:00Z'))).toBe('2526');
  });

  it('respects a custom financialYearStartMonth (July = 7)', () => {
    expect(getFinancialYearCode(new Date('2026-06-15T10:00:00+05:30'), 7)).toBe('2526');
    expect(getFinancialYearCode(new Date('2026-07-01T00:00:00+05:30'), 7)).toBe('2627');
  });
});
