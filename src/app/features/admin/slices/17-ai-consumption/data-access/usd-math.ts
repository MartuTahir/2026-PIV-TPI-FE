import { DecimalUsd } from './ai-consumption-timeseries.models';

// TODO(ai-consumption-base): these exact money helpers belong to the slice base (prompt 0).

const DECIMAL_USD = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Decimals llm-service sends at most in an amount. */
export const USD_SCALE = 4;

/** An amount as an integer count of 1/10^`USD_SCALE` dollars, or `null` when it is not a decimal. */
function toUnits(amount: DecimalUsd): bigint | null {
  const match = DECIMAL_USD.exec(amount.trim());
  if (!match) {
    return null;
  }
  const [, sign, integerDigits, decimals = ''] = match;
  const kept = decimals.slice(0, USD_SCALE).padEnd(USD_SCALE, '0');
  const units = BigInt(integerDigits + kept);
  return sign ? -units : units;
}

function fromUnits(units: bigint): DecimalUsd {
  const sign = units < 0n ? '-' : '';
  const digits = (units < 0n ? -units : units).toString().padStart(USD_SCALE + 1, '0');
  return `${sign}${digits.slice(0, -USD_SCALE)}.${digits.slice(-USD_SCALE)}`;
}

/**
 * Adds exact decimal amounts without turning them into a `number`, so the total of many periods
 * keeps every cent the server sent.
 *
 * @param amounts Decimal strings from llm-service; a text that is not a decimal is ignored.
 * @returns The total with four decimals, e.g. `"5.0000"`.
 */
export function sumUsd(amounts: readonly DecimalUsd[]): DecimalUsd {
  return fromUnits(amounts.reduce((total, amount) => total + (toUnits(amount) ?? 0n), 0n));
}

/**
 * Average of an amount over a count (cost per call), rounded half up to four decimals on integers.
 *
 * @returns The average, or `null` when the count is zero.
 */
export function averageUsd(total: DecimalUsd, count: number): DecimalUsd | null {
  const units = toUnits(total);
  if (units === null || count <= 0) {
    return null;
  }
  const divisor = BigInt(count);
  return fromUnits((units * 2n + divisor) / (divisor * 2n));
}

/**
 * Change of an amount against a previous one, in percent, only to show it: it is never stored,
 * compared against a limit or sent back.
 *
 * @returns The change (`25` is +25 %), or `null` when the previous amount is zero or unreadable.
 */
export function percentChange(current: DecimalUsd, previous: DecimalUsd): number | null {
  const now = toUnits(current);
  const before = toUnits(previous);
  if (now === null || before === null || before === 0n) {
    return null;
  }
  return (Number(now - before) / Number(before)) * 100;
}
