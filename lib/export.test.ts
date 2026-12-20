import { describe, it, expect } from 'vitest';
import {
  buildExportMatrix,
  sanitizeSpreadsheetCell,
  toCsvString,
  type ExportColumn,
} from './export';

interface SampleRow {
  name: string;
  amount: number;
  note: string | null;
}

const COLUMNS: ExportColumn<SampleRow>[] = [
  { header: 'Name', accessor: (r) => r.name },
  { header: 'Amount', accessor: (r) => r.amount },
  { header: 'Note', accessor: (r) => r.note },
];

describe('export helpers', () => {
  it('neutralizes spreadsheet formula-injection prefixes on strings', () => {
    expect(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0')).toBe('\'=CMD|"/C calc"!A0');
    expect(sanitizeSpreadsheetCell('+123')).toBe("'+123");
    expect(sanitizeSpreadsheetCell('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell(42)).toBe(42);
    expect(sanitizeSpreadsheetCell(-42)).toBe(-42);
    expect(sanitizeSpreadsheetCell(null)).toBe('');
  });

  it('builds a header + row matrix and serializes RFC 4180 CSV', () => {
    const rows: SampleRow[] = [
      { name: 'Acme, "Prints"', amount: 1500.5, note: 'Line 1\nLine 2' },
      { name: '=HYPERLINK("http://bad")', amount: 200, note: null },
    ];

    const matrix = buildExportMatrix(rows, COLUMNS);
    expect(matrix).toEqual([
      ['Name', 'Amount', 'Note'],
      ['Acme, "Prints"', 1500.5, 'Line 1\nLine 2'],
      ['\'=HYPERLINK("http://bad")', 200, ''],
    ]);

    const csv = toCsvString(rows, COLUMNS);
    expect(csv).toBe(
      'Name,Amount,Note\r\n' +
        '"Acme, ""Prints""",1500.5,"Line 1\nLine 2"\r\n' +
        '"\'=HYPERLINK(""http://bad"")",200,'
    );
  });
});
