import {
  DecimalUsd,
  IsoDate,
  TimeseriesGranularity,
  TimeseriesPoint,
} from './ai-consumption-timeseries.models';

// TODO(ai-consumption-base): formatUsd belongs to the money helpers of the slice base (prompt 0).

const DECIMAL_USD = /^(-?)(\d+)(?:\.(\d+))?$/;
const ZERO_USD = /^-?0+(?:\.0+)?$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Fewest decimals shown for an amount; extra zeros beyond them are trimmed (1.8000 → 1,80). */
const MIN_FRACTION_DIGITS = 2;

/**
 * Formats an exact decimal amount for display without turning it into a `number`, so no precision
 * is lost: the integer part is grouped by the locale (with `BigInt`) and the decimals are copied
 * from the text, keeping at least two.
 *
 * @param amount Decimal string from llm-service, e.g. `"1234.5000"`.
 * @param locale Active locale, e.g. `es-AR`.
 * @param fractionDigits Fixed number of decimals, rounded half up on the text; by default every
 *   significant decimal is kept. A fixed count lines the amounts up in a column.
 * @returns The amount with the `US$` prefix, e.g. `US$ 1.234,50`; the text as it came when it is
 *   not a decimal string.
 */
export function formatUsd(amount: DecimalUsd, locale: string, fractionDigits?: number): string {
  const match = DECIMAL_USD.exec(amount.trim());
  if (!match) {
    return amount;
  }
  const [, sign, integerDigits, decimals = ''] = match;
  const [integerPart, fraction] =
    fractionDigits === undefined
      ? [integerDigits, decimals.replace(/0+$/, '').padEnd(MIN_FRACTION_DIGITS, '0')]
      : roundDecimals(integerDigits, decimals, fractionDigits);
  const integer = new Intl.NumberFormat(locale).format(BigInt(integerPart));
  const separator = fraction ? decimalSeparator(locale) : '';
  return `US$ ${sign}${integer}${separator}${fraction}`;
}

/** Rounds the digits of a decimal half up to `digits` decimals, on the text, with `BigInt`. */
function roundDecimals(integerDigits: string, decimals: string, digits: number): [string, string] {
  if (decimals.length <= digits) {
    return [integerDigits, decimals.padEnd(digits, '0')];
  }
  const roundUp = Number(decimals[digits]) >= 5 ? 1n : 0n;
  const scaled = (BigInt(integerDigits + decimals.slice(0, digits)) + roundUp)
    .toString()
    .padStart(digits + 1, '0');
  return [scaled.slice(0, scaled.length - digits), scaled.slice(scaled.length - digits)];
}

function decimalSeparator(locale: string): string {
  return (
    new Intl.NumberFormat(locale).formatToParts(1.5).find(part => part.type === 'decimal')?.value ??
    '.'
  );
}

/** Whether a decimal amount is zero, read from its text. */
export function isZeroUsd(amount: DecimalUsd): boolean {
  return ZERO_USD.test(amount.trim());
}

/**
 * Value of a cost for the chart. The only place the amount becomes a `number`, and only to draw a
 * bar: it is never added, compared or sent back.
 */
export function toChartValue(amount: DecimalUsd): number {
  const value = Number(amount);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Formats a UTC date with two-digit day and month in the order of the locale. Some locales (es-AR)
 * ignore `2-digit` for the month when the year is left out, so the numeric parts are padded here.
 */
function formatUtcParts(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
    .formatToParts(date)
    .map(part =>
      (part.type === 'day' || part.type === 'month') && /^\d$/.test(part.value)
        ? `0${part.value}`
        : part.value,
    )
    .join('');
}

function utcDate(iso: IsoDate): Date | null {
  const match = ISO_DATE.exec(iso);
  return match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
}

/**
 * Formats a period date in UTC. A plain `new Date('2026-10-01')` shown in the browser time zone
 * (UTC-3) would read 30/09; formatting with `timeZone: 'UTC'` keeps the date the server sent.
 *
 * @param iso Date from llm-service, `yyyy-MM-dd`.
 * @param locale Active locale.
 * @returns The date as `dd/MM/yyyy` in `es-AR`; the text as it came when it is not a date.
 */
export function formatUtcDate(iso: IsoDate, locale: string): string {
  const date = utcDate(iso);
  return date
    ? formatUtcParts(date, locale, { day: '2-digit', month: '2-digit', year: 'numeric' })
    : iso;
}

/**
 * Short label of a period for the chart axis: the day (`01/10`), the first day of the week
 * (`28/09`) or the month (`oct 2026`), always in UTC.
 *
 * @param point Period to label.
 * @param granularity How the series is grouped.
 * @param locale Active locale.
 */
export function periodLabel(
  point: TimeseriesPoint,
  granularity: TimeseriesGranularity,
  locale: string,
): string {
  const date = utcDate(point.periodStart);
  if (!date) {
    return point.periodStart;
  }
  return granularity === 'month'
    ? formatUtcParts(date, locale, { month: 'short', year: 'numeric' })
    : formatUtcParts(date, locale, { day: '2-digit', month: '2-digit' });
}

/**
 * Whether the range has no consumption at all. The server sends every period, also the empty ones,
 * so an empty range is a list of zeros, not an empty list (both count as empty here).
 */
export function hasNoConsumption(points: readonly TimeseriesPoint[]): boolean {
  return points.every(point => point.calls === 0 && isZeroUsd(point.costUsd));
}
