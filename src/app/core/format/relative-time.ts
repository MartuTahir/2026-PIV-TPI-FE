import { DateInput } from './regional-format';

export interface RelativeTimeOptions {
  /** The reference instant to measure against. Defaults to the current moment. */
  now?: Date | number;
  /** BCP 47 language tag (e.g., 'es', 'en', 'es-AR'). Defaults to 'es'. */
  locale?: string;
  /** Whether to use numeric values ('always') or linguistic equivalents ('auto', e.g. 'yesterday'). Defaults to 'auto'. */
  numeric?: Intl.RelativeTimeFormatNumeric;
  /** Length of the formatted message ('long', 'short', 'narrow'). Defaults to 'long'. */
  style?: Intl.RelativeTimeFormatStyle;
}

const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 60 * MINUTE_SECONDS;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const MONTH_SECONDS = 30 * DAY_SECONDS;
const YEAR_SECONDS = 365 * DAY_SECONDS;

/**
 * Transforms a date or timestamp into a localized relative time string using Intl.RelativeTimeFormat.
 *
 * Examples (with numeric: 'auto'):
 * - < 60s: "ahora" (es) / "now" (en)
 * - 5 min ago: "hace 5 minutos" (es) / "5 minutes ago" (en)
 * - 2 hours ago: "hace 2 horas" (es) / "2 hours ago" (en)
 * - 1 day ago: "ayer" (es) / "yesterday" (en)
 * - 3 days ago: "hace 3 días" (es) / "3 days ago" (en)
 *
 * @param value Instant as ISO string, timestamp number, or Date object.
 * @param options Configuration options including reference time and locale.
 * @returns Formatted relative time string, or empty string if input is invalid or empty.
 */
export function formatRelativeTime(value: DateInput, options?: RelativeTimeOptions): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const then =
    value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  if (Number.isNaN(then)) {
    return '';
  }

  const reference = options?.now;
  const now =
    reference instanceof Date
      ? reference.getTime()
      : typeof reference === 'number'
        ? reference
        : Date.now();

  // A server clock slightly ahead of the browser client must not read as the future.
  const elapsedSeconds = Math.max((now - then) / 1000, 0);

  const locale = options?.locale ?? 'es';
  const numeric = options?.numeric ?? 'auto';
  const style = options?.style ?? 'long';

  let formatter: Intl.RelativeTimeFormat;
  try {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric, style });
  } catch {
    formatter = new Intl.RelativeTimeFormat('es', { numeric, style });
  }

  if (elapsedSeconds < MINUTE_SECONDS) {
    return formatter.format(0, 'second');
  }
  if (elapsedSeconds < HOUR_SECONDS) {
    return formatter.format(-Math.floor(elapsedSeconds / MINUTE_SECONDS), 'minute');
  }
  if (elapsedSeconds < DAY_SECONDS) {
    return formatter.format(-Math.floor(elapsedSeconds / HOUR_SECONDS), 'hour');
  }
  if (elapsedSeconds < WEEK_SECONDS) {
    return formatter.format(-Math.floor(elapsedSeconds / DAY_SECONDS), 'day');
  }
  if (elapsedSeconds < MONTH_SECONDS) {
    return formatter.format(-Math.floor(elapsedSeconds / WEEK_SECONDS), 'week');
  }
  if (elapsedSeconds < YEAR_SECONDS) {
    return formatter.format(-Math.floor(elapsedSeconds / MONTH_SECONDS), 'month');
  }
  return formatter.format(-Math.floor(elapsedSeconds / YEAR_SECONDS), 'year');
}
