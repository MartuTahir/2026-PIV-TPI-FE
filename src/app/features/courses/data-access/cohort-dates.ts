/** Usual length of a cohort, used to prefill the end date from the start date. */
export const DEFAULT_COHORT_LENGTH_MONTHS = 4;

/** Usual length of any other date range (an enrollment period), from its start date. */
export const DEFAULT_RANGE_DAYS = 7;

/** Usual length of a class, used to suggest its end time from the start. */
export const DEFAULT_CLASS_LENGTH_HOURS = 2;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;

/** Adds hours to a 24-hour `'HH:mm'` time, capped at 23:59. Returns `''` for an invalid time. */
export function addHoursTime(time: string, hours: number): string {
  const match = TIME.exec(time.trim());
  if (!match) return '';
  const minutes = Math.min(Number(match[1]) * 60 + Number(match[2]) + hours * 60, 23 * 60 + 59);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** `'yyyy-mm-dd'` → `'dd/mm/yyyy'`; anything else → `''`. */
export function formatDisplayDate(iso: string): string {
  const match = ISO_DATE.exec(iso.trim());
  if (!match) return '';
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/**
 * Adds days to a `'yyyy-mm-dd'` date. Returns `''` for an invalid date.
 */
export function addDaysIso(iso: string, days: number): string {
  const match = ISO_DATE.exec(iso.trim());
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/**
 * Adds whole months to a `'yyyy-mm-dd'` date, clamping the day to the target month
 * (`2027-08-31` + 6 → `2028-02-29`). Returns `''` for an invalid date.
 */
export function addMonthsIso(iso: string, months: number): string {
  const match = ISO_DATE.exec(iso.trim());
  if (!match) return '';
  const monthIndex = Number(match[2]) - 1 + months;
  const year = Number(match[1]) + Math.floor(monthIndex / 12);
  const month = (((monthIndex % 12) + 12) % 12) + 1;
  const day = Math.min(Number(match[3]), daysInMonth(year, month));
  return toIso(year, month, day);
}
