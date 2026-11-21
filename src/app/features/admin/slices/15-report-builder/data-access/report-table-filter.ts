/**
 * Search and column filters of the results table. The builder loads the whole report, so these
 * run on every row (the backend only knows ids, not the names of courses and challenges that the
 * user searches by). All functions are pure and unit-tested in `report-table-filter.spec.ts`.
 */

/** A row of the report as the table needs it: what it shows and what the filters read. */
export interface ReportTableRow {
  /** Cells by column key, as the table draws them. */
  readonly cells: Readonly<Record<string, string | number>>;
  /** Text of each dimension of the row, as the user reads it. */
  readonly dimensions: Readonly<Record<string, string>>;
  /** Value of each metric; null when the backend has none for that group. */
  readonly values: Readonly<Record<string, number | null>>;
  /** Everything the row says in its dimensions, normalized, for the search. */
  readonly haystack: string;
}

/** What the user typed or chose to narrow the rows. */
export interface ReportTableFilters {
  readonly query: string;
  /** Chosen text by dimension; a missing key or an empty text means every value. */
  readonly dimensions: Readonly<Record<string, string>>;
  /** Bounds typed by metric, as text; a bound that is not a number is ignored. */
  readonly ranges: Readonly<Record<string, ReportRangeFilter>>;
}

/** Lower and upper bound of a metric column, as typed. */
export interface ReportRangeFilter {
  readonly min: string;
  readonly max: string;
}

/** No search and no filter. */
export const NO_FILTERS: ReportTableFilters = { query: '', dimensions: {}, ranges: {} };

/**
 * Lowercase, accent-free form of a text, so a search for "programacion" finds "Programación".
 *
 * @param text any text
 */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Reads a bound typed in a range filter. A comma is accepted as the decimal mark.
 *
 * @param text what the user typed
 * @returns the number, or null when there is none or it is not one
 */
export function parseBound(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** True when the range has at least one bound that is a number. */
function isActiveRange(range: ReportRangeFilter): boolean {
  return parseBound(range.min) !== null || parseBound(range.max) !== null;
}

/**
 * Tells whether a row passes the search and every filter. A row with no value ("—") in a metric
 * with a bound does not pass it.
 *
 * @param row the row
 * @param filters search and filters in force
 */
export function rowMatches(row: ReportTableRow, filters: ReportTableFilters): boolean {
  const query = normalizeText(filters.query);
  if (query !== '' && !row.haystack.includes(query)) {
    return false;
  }
  for (const [dimension, chosen] of Object.entries(filters.dimensions)) {
    if (chosen !== '' && row.dimensions[dimension] !== chosen) {
      return false;
    }
  }
  for (const [metric, range] of Object.entries(filters.ranges)) {
    const min = parseBound(range.min);
    const max = parseBound(range.max);
    if (min === null && max === null) {
      continue;
    }
    const value = row.values[metric];
    if (value === null || value === undefined) {
      return false;
    }
    if ((min !== null && value < min) || (max !== null && value > max)) {
      return false;
    }
  }
  return true;
}

/**
 * Number of filters in force, for "Clear filters (n)": the search counts as one, and so does each
 * dimension with a chosen value and each metric with a bound.
 *
 * @param filters search and filters
 */
export function activeFilterCount(filters: ReportTableFilters): number {
  const query = normalizeText(filters.query) === '' ? 0 : 1;
  const dimensions = Object.values(filters.dimensions).filter(chosen => chosen !== '').length;
  return query + dimensions + activeRangeCount(filters);
}

/** Metrics with a bound in force; the ones that live in the "More filters" disclosure. */
export function activeRangeCount(filters: ReportTableFilters): number {
  return Object.values(filters.ranges).filter(isActiveRange).length;
}

/**
 * The distinct texts a dimension takes in the rows, sorted for a select.
 *
 * @param rows every row of the report
 * @param dimension the dimension
 * @param locale language to sort by
 */
export function distinctValues(
  rows: readonly ReportTableRow[],
  dimension: string,
  locale: string,
): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    const text = row.dimensions[dimension];
    if (text !== undefined) {
      values.add(text);
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b, locale, { numeric: true }));
}
