/**
 * Date helpers shared by the admin filters that talk to native date controls.
 * Both build their value in the browser's local time, which is what the
 * `date` and `datetime-local` inputs use, so a `min`/`max` comparison against
 * these strings matches what the user sees in the picker.
 */

/** Shortest period a report may cover, in days with both ends included (SYS-05). */
export const MIN_PERIOD_DAYS = 7;

/** Length of the period a report starts with, in days with both ends included (SYS-05). */
export const DEFAULT_PERIOD_DAYS = 30;

/** Longest period a report may cover, in days with both ends included (SYS-05). */
export const MAX_PERIOD_DAYS = 180;

const MILLISECONDS_PER_DAY = 86_400_000;

/** Today's date as a `yyyy-MM-dd` value for a native `date` input, in local time. */
export function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Date one week (7 days) before now as a `yyyy-MM-dd` value for a native `date` input, in local time. */
export function weekAgoIsoDate(now: Date = new Date()): string {
  const past = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  return todayIsoDate(past);
}

/** Current instant as a `yyyy-MM-ddTHH:mm` value for a native `datetime-local` input, in local time. */
export function nowLocalDateTime(now: Date = new Date()): string {
  const hours = `${now.getHours()}`.padStart(2, '0');
  const minutes = `${now.getMinutes()}`.padStart(2, '0');
  return `${todayIsoDate(now)}T${hours}:${minutes}`;
}

/**
 * First day of the default period, the one that ends on the day of `now`: it
 * covers the requested days with both ends included, as the backend resolves
 * a missing start. The day is moved on the calendar, not by a number
 * of milliseconds, so a daylight saving change does not shift it.
 *
 * @param now instant the period ends on; defaults to the current one
 * @param days inclusive period length, from SYS-05 when supplied by the caller
 * @returns the first day, `yyyy-MM-dd`, in local time
 */
export function defaultPeriodStartIsoDate(
  now: Date = new Date(),
  days = DEFAULT_PERIOD_DAYS,
): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return todayIsoDate(start);
}

/**
 * Calendar days of a period, both ends included (a single day is 1), the way
 * the backend counts it. Each date is read as UTC midnight, where every day
 * lasts exactly 24 hours, so the count does not depend on the browser's time
 * zone nor on daylight saving changes. An inverted period gives less than 1.
 *
 * @param from first day, `yyyy-MM-dd`
 * @param to last day, `yyyy-MM-dd`
 * @returns the number of days, or NaN when a date is not `yyyy-MM-dd`
 */
export function periodDays(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / MILLISECONDS_PER_DAY) + 1;
}

/** UTC midnight of a `yyyy-MM-dd` date, in milliseconds; NaN when it is malformed. */
function utcDay(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}
