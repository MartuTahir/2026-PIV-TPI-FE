/** Calendar date in ISO-8601, UTC, as llm-service reads and writes it (`yyyy-MM-dd`). */
type IsoDate = string;

/** Longest range the timeseries accepts, in months (llm-service `TimeseriesQuery.MAX_MONTHS`). */
export const MAX_RANGE_MONTHS = 12;

/** Years llm-service accepts in `from` and `to` (`ConsumptionFilter.MIN_YEAR`/`MAX_YEAR`). */
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;

/** Why a range cannot be sent; the server would answer `422 invalid_parameter`. */
export type RangeProblem = 'missing' | 'invalidDate' | 'yearOutOfRange' | 'fromAfterTo' | 'tooLong';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar date without time zone, so nothing shifts with the browser offset. */
interface CivilDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/**
 * Reads a `yyyy-MM-dd` date, rejecting impossible days such as 2026-02-30.
 *
 * @param value Text typed in a date field.
 * @returns The date, or `null` when it is not a real ISO date.
 */
function parseIsoDate(value: IsoDate): CivilDate | null {
  const match = ISO_DATE.exec(value);
  if (!match) {
    return null;
  }
  const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  if (
    date.month < 1 ||
    date.month > 12 ||
    date.day < 1 ||
    date.day > daysInMonth(date.year, date.month)
  ) {
    return null;
  }
  return date;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIso({ year, month, day }: CivilDate): IsoDate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Adds whole months like Java's `LocalDate.plusMonths`: the day is clamped to the end of the target
 * month, so 2026-01-31 plus one month is 2026-02-28.
 */
function plusMonths(date: CivilDate, months: number): CivilDate {
  const monthIndex = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

function plusDays(date: CivilDate, days: number): CivilDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function compare(a: CivilDate, b: CivilDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/**
 * Last `to` the server accepts for a given `from`: `from` plus 12 months minus one day, exactly as
 * llm-service computes it (`from.plusMonths(12).minusDays(1)`).
 *
 * @param from Start of the range, `yyyy-MM-dd`.
 * @returns The last allowed end, or `null` when `from` is not a valid date.
 */
export function lastAllowedTo(from: IsoDate): IsoDate | null {
  const start = parseIsoDate(from);
  return start ? toIso(plusDays(plusMonths(start, MAX_RANGE_MONTHS), -1)) : null;
}

/**
 * Checks a range before asking the server, with the same rules llm-service applies. The server
 * still validates it: a `422` that gets through is shown as it comes.
 *
 * @param from Start of the range, inclusive.
 * @param to End of the range, inclusive.
 * @returns The first problem found, or `null` when the range can be sent.
 */
export function validateRange(from: IsoDate, to: IsoDate): RangeProblem | null {
  if (!from || !to) {
    return 'missing';
  }
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end) {
    return 'invalidDate';
  }
  if ([start, end].some(date => date.year < MIN_YEAR || date.year > MAX_YEAR)) {
    return 'yearOutOfRange';
  }
  if (compare(start, end) > 0) {
    return 'fromAfterTo';
  }
  return compare(end, plusDays(plusMonths(start, MAX_RANGE_MONTHS), -1)) > 0 ? 'tooLong' : null;
}

/** Date field a range problem is shown on. */
export type RangeField = 'from' | 'to';

/**
 * Field to show a range problem on: the date that is missing, unreadable or out of the years, and
 * "Hasta" for a range that is reversed or too long, since that is the date usually moved to fix it.
 *
 * @param from Start of the range.
 * @param to End of the range.
 * @param problem Problem found by {@link validateRange}.
 */
export function rangeProblemField(from: IsoDate, to: IsoDate, problem: RangeProblem): RangeField {
  switch (problem) {
    case 'missing':
      return from ? 'to' : 'from';
    case 'invalidDate':
      return parseIsoDate(from) ? 'to' : 'from';
    case 'yearOutOfRange': {
      const start = parseIsoDate(from);
      return start && start.year >= MIN_YEAR && start.year <= MAX_YEAR ? 'to' : 'from';
    }
    default:
      return 'to';
  }
}

/**
 * Range of the same length that ends the day before `from`, to compare the total against it.
 *
 * @param from Start of a valid range.
 * @param to End of a valid range.
 * @returns The previous range, or `null` when the range is invalid or the previous one would
 *   start before the years the server accepts.
 */
export function previousRange(from: IsoDate, to: IsoDate): { from: IsoDate; to: IsoDate } | null {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end || validateRange(from, to)) {
    return null;
  }
  const days = Math.round(
    (Date.UTC(end.year, end.month - 1, end.day) -
      Date.UTC(start.year, start.month - 1, start.day)) /
      86_400_000,
  );
  const previousEnd = plusDays(start, -1);
  const previous = { from: toIso(plusDays(previousEnd, -days)), to: toIso(previousEnd) };
  // Same days, but around a 29th of February the 12-month rule of the server may still refuse it.
  return validateRange(previous.from, previous.to) ? null : previous;
}

/**
 * Range the screen opens with: the last three calendar months up to today, both in UTC. It fits in
 * the 12-month limit and shows a few weeks or months whatever the granularity.
 *
 * @param now Current instant; the date is taken in UTC, as the server cuts its periods.
 * @returns `from` (first day of the month two months back) and `to` (today).
 */
export function defaultRange(now: Date): { from: IsoDate; to: IsoDate } {
  const today: CivilDate = {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
    day: now.getUTCDate(),
  };
  const start = plusMonths({ ...today, day: 1 }, -2);
  return { from: toIso(start), to: toIso(today) };
}
