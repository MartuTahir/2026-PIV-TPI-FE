/**
 * Money helpers of the AI consumption screens.
 *
 * The llm-service (Tema 07) sends every amount as an exact decimal string in USD with up to four
 * decimals (`"16.7500"`) and never as a JSON number. These helpers keep that string exact when they
 * show it; only percentages turn amounts into numbers, and only to draw them, never to validate.
 */

/** An amount in USD exactly as the service sends it: a decimal string with up to four decimals. */
export type DecimalUsd = string;

/** A non-negative amount with up to four decimals, the only shape the service accepts. */
const USD_AMOUNT_PATTERN = /^\d+(\.\d{1,4})?$/;

/** An amount the service may send, including a negative remaining amount. */
const SIGNED_DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Decimals an amount always shows. */
const MIN_DECIMALS = 2;

/** What a missing value shows. */
const EMPTY_VALUE = '—';

/** Highest number of decimals a percentage shows. */
const PERCENT_DECIMALS = 2;

/** Marker written before every amount. */
const USD_PREFIX = 'US$ ';

/**
 * Whether an amount typed by the admin has the shape the service accepts. The service still has
 * the last word: this only avoids a request that is bound to fail with `422 invalid_amount`.
 *
 * @param value amount as typed.
 * @returns true for a non-negative amount with up to four decimals.
 */
export function isValidUsdAmount(value: string): boolean {
  return USD_AMOUNT_PATTERN.test(value.trim());
}

/**
 * Writes an amount for the admin without rounding it: the integer part is grouped with the
 * separators of the locale and every significant decimal is kept (at least two).
 *
 * @param amount amount as the service sends it.
 * @param locale locale of the active language (`I18nPort.locale()`).
 * @returns the amount with its USD marker, or the input untouched when it cannot be read.
 */
export function formatUsd(amount: DecimalUsd, locale: string): string {
  const parts = SIGNED_DECIMAL_PATTERN.exec(amount.trim());
  if (!parts) {
    return amount;
  }
  const [, sign, integer, fraction = ''] = parts;
  const grouped = new Intl.NumberFormat(locale, { useGrouping: true }).format(BigInt(integer));
  const decimals = fraction.padEnd(MIN_DECIMALS, '0').replace(/0+$/, '').padEnd(MIN_DECIMALS, '0');
  return `${sign}${USD_PREFIX}${grouped}${decimalSeparatorOf(locale)}${decimals}`;
}

/**
 * Share of a whole, to draw a bar or a percentage. Never use it to compare or validate amounts.
 *
 * @param part amount consumed.
 * @param whole amount it is measured against.
 * @returns the percentage, or null when the whole is not positive or an amount cannot be read.
 */
export function percentOf(part: DecimalUsd, whole: DecimalUsd): number | null {
  const partValue = Number(part);
  const wholeValue = Number(whole);
  if (!Number.isFinite(partValue) || !Number.isFinite(wholeValue) || wholeValue <= 0) {
    return null;
  }
  return (partValue / wholeValue) * 100;
}

/**
 * Writes a percentage with at most two decimals in the locale.
 *
 * @param value percentage as the service sends it (`"25.00"`) or as `percentOf` computes it.
 * @param locale locale of the active language.
 * @returns the percentage followed by ` %`, or a dash when there is none.
 */
export function formatPercent(value: string | number | null, locale: string): string {
  const numeric = typeof value === 'string' ? Number(value) : value;
  if (numeric === null || !Number.isFinite(numeric)) {
    return EMPTY_VALUE;
  }
  const text = new Intl.NumberFormat(locale, { maximumFractionDigits: PERCENT_DECIMALS }).format(
    numeric,
  );
  return `${text} %`;
}

/**
 * Decimal separator of a locale.
 *
 * @param locale locale to ask.
 * @returns the separator, a dot when the locale does not report one.
 */
function decimalSeparatorOf(locale: string): string {
  return (
    new Intl.NumberFormat(locale).formatToParts(1.1).find(part => part.type === 'decimal')?.value ??
    '.'
  );
}
