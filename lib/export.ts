import * as XLSX from 'xlsx';

export interface ExportColumn<T> {
  header: string;
  accessor: (row: T) => string | number | boolean | null | undefined;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX) by prefixing dangerous
 * leading characters with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = String(value);
  return FORMULA_PREFIX_RE.test(text) ? `'${text}` : text;
}

export function buildExportMatrix<T>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[]
): (string | number | boolean)[][] {
  const headers = columns.map((col) => sanitizeSpreadsheetCell(col.header));
  const body = rows.map((row) => columns.map((col) => sanitizeSpreadsheetCell(col.accessor(row))));
  return [headers, ...body];
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvString<T>(rows: readonly T[], columns: readonly ExportColumn<T>[]): string {
  const matrix = buildExportMatrix(rows, columns);
  return matrix.map((line) => line.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportToCsv<T>(
  filename: string,
  rows: readonly T[],
  columns: readonly ExportColumn<T>[]
): void {
  const csv = '\uFEFF' + toCsvString(rows, columns);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToXlsx<T>(
  filename: string,
  sheetName: string,
  rows: readonly T[],
  columns: readonly ExportColumn<T>[]
): void {
  const matrix = buildExportMatrix(rows, columns);
  const worksheet = XLSX.utils.aoa_to_sheet(matrix);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || 'Data');
  const outName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, outName);
}
