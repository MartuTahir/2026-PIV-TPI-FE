/** Spreadsheets in es-AR split on `;`, since the decimal separator is the comma. */
export const CSV_SEPARATOR = ';';

/** Byte order mark, so spreadsheets read the accents of the file as UTF-8. */
const BOM = '\uFEFF';

/** First characters a spreadsheet reads as the start of a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV field, quoted when it holds the separator, a quote or a line break. A field that a
 * spreadsheet would run as a formula (`=`, `+`, `-`, `@`, tab or carriage return first) gets a
 * leading `'`, so a name or a note typed by a user is shown as text (CSV injection).
 */
export function csvField(value: string): string {
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A whole CSV file: the rows (header first) joined with CRLF, starting with a BOM. */
export function csvDocument(rows: readonly (readonly string[])[]): string {
  return BOM + rows.map(row => row.map(csvField).join(CSV_SEPARATOR)).join('\r\n') + '\r\n';
}
