/** Storage key where the user's/admin's default page size preference is saved. */
export const DEFAULT_PAGE_SIZE_STORAGE_KEY = 'tpi.pagination.defaultPageSize';

/** Institutional standard default page size across the platform. */
export const DEFAULT_PAGE_SIZE = 10;

/** Standard page size choices available in the settings selector. */
export const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [10, 20, 30, 50, 100];

/**
 * Parses and validates a raw string or number into a positive integer page size.
 *
 * @param value raw value from storage or input
 * @returns a positive integer or null if invalid
 */
export function parsePageSize(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Returns the globally configured default page size, or null if unconfigured.
 */
export function readConfiguredDefaultPageSize(): number | null {
  try {
    const stored = localStorage.getItem(DEFAULT_PAGE_SIZE_STORAGE_KEY);
    return parsePageSize(stored);
  } catch {
    return null;
  }
}

/**
 * Returns the globally configured default page size.
 * Defaults to 10 when storage is unreadable, empty or invalid.
 */
export function readDefaultPageSize(): number {
  return readConfiguredDefaultPageSize() ?? DEFAULT_PAGE_SIZE;
}

/**
 * Persists the globally configured default page size.
 *
 * @param size default items per page to remember
 */
export function persistDefaultPageSize(size: number): void {
  const valid = parsePageSize(size);
  if (valid === null) return;
  try {
    localStorage.setItem(DEFAULT_PAGE_SIZE_STORAGE_KEY, String(valid));
  } catch {
    // Persistence is optional.
  }
}

/**
 * Page size a screen remembered in a previous visit.
 *
 * Checks in order:
 * 1. The page size previously remembered for this specific screen (`key`).
 * 2. The user's globally configured default page size (`tpi.pagination.defaultPageSize`), if set.
 * 3. The screen's initial `fallback` size (or 10 when none was specified).
 *
 * @param key per-screen storage key
 * @param fallback size of a first visit when no global default is set
 */
export function readPersistedPageSize(key: string, fallback?: number): number {
  try {
    const stored = parsePageSize(localStorage.getItem(key));
    if (stored !== null) {
      return stored;
    }
    const configured = readConfiguredDefaultPageSize();
    if (configured !== null) {
      return configured;
    }
    return fallback ?? DEFAULT_PAGE_SIZE;
  } catch {
    return fallback ?? DEFAULT_PAGE_SIZE;
  }
}

/**
 * Remembers the page size of a screen. The list keeps working when browser storage is
 * unavailable (private windows, blocked site data), so a failure is not reported.
 *
 * @param key per-screen storage key
 * @param size items per page to remember
 */
export function persistPageSize(key: string, size: number): void {
  const valid = parsePageSize(size);
  if (valid === null) return;
  try {
    localStorage.setItem(key, String(valid));
  } catch {
    // Persistence is optional.
  }
}

/**
 * Builds an array of page size numbers ensuring `currentSize` is included and sorted ascending.
 *
 * @param baseOptions default choices (e.g. [10, 20, 30, 50, 100])
 * @param currentSize size to ensure is in the list
 */
export function buildPageSizeOptions(
  baseOptions: readonly number[] = DEFAULT_PAGE_SIZE_OPTIONS,
  currentSize: number = readDefaultPageSize(),
): number[] {
  const set = new Set(baseOptions);
  if (currentSize > 0) {
    set.add(currentSize);
  }
  return Array.from(set).sort((a, b) => a - b);
}
