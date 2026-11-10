import { formatWeight as formatWeightIn, weightFitsHundredths } from './open-answer-criteria.rules';

/** Weights are summed in hundredths so that 33.33 + 33.33 + 33.34 is exactly 10000. */
const FULL_HUNDREDTHS = 10_000;

/** How far from 100 a sum of weights may be and still count as 100, in hundredths. */
const SUM_TOLERANCE_HUNDREDTHS = 5;

/**
 * A weight in hundredths: the integer that the arithmetic runs on, free of float noise.
 * @param value a weight in percent
 * @returns the weight times 100, rounded
 */
export const toHundredths = (value: number): number => Math.round(value * 100);

/**
 * The weight a hundredths count stands for, as the stored number: 3333 is 33.33.
 * @param hundredths an integer count of hundredths
 * @returns the weight in percent
 */
export const fromHundredths = (hundredths: number): number => hundredths / 100;

/**
 * A weight rounded to two decimals, the most the service stores.
 * @param value a weight in percent
 * @returns the same weight with at most two decimals
 */
export const round2 = (value: number): number => fromHundredths(toHundredths(value));

/**
 * The values a weight select offers: multiples of 5 from 5 to 100, the even shares of 100
 * among 2 to `rows` parts (50, 33.33, 25, ... 12.5), 0, and their negatives when
 * `allowNegative`. The `current` value is added when the list does not have it.
 * @param options.rows          how many rows (options or blanks) share the 100
 * @param options.allowNegative whether penalties (negative weights) are offered
 * @param options.current       the value the row holds now, or null
 * @returns the values from the highest to the lowest, without duplicates
 */
export const weightChoices = (options: {
  rows: number;
  allowNegative: boolean;
  current: number | null;
}): number[] => {
  const hundredths = new Set<number>([0]);
  for (let value = 5; value <= 100; value += 5) hundredths.add(value * 100);
  for (let parts = 2; parts <= options.rows; parts++) {
    hundredths.add(Math.round(FULL_HUNDREDTHS / parts));
  }
  const values = new Set<number>([...hundredths].map(fromHundredths));
  if (options.allowNegative) {
    for (const value of [...values]) {
      if (value > 0) values.add(-value);
    }
  }
  if (options.current !== null && Number.isFinite(options.current)) {
    values.add(round2(options.current));
  }
  return [...values].sort((a, b) => b - a);
};

/**
 * Whether some weights add up to 100 with a tolerance of 0.05 (5 hundredths), as the service
 * checks the positive weights of a multiple-choice question.
 * @param values the weights to add
 * @returns true when the sum is within 5 hundredths of 100
 */
export const sumsToHundred = (values: readonly number[]): boolean =>
  Math.abs(sumHundredths(values) - FULL_HUNDREDTHS) <= SUM_TOLERANCE_HUNDREDTHS;

/**
 * The sum of some weights in hundredths, exact for two decimals.
 * @param values the weights to add
 * @returns the sum as an integer count of hundredths
 */
export const sumHundredths = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + toHundredths(value), 0);

/**
 * A weight as the professor reads it: a comma as decimal separator and no trailing zeros
 * ("33,33", "12,5", "50").
 * @param value the weight in percent
 * @returns the formatted number
 */
export const formatWeight = (value: number): string => formatWeightIn(value, 'es');

/**
 * Even shares of 100 among `rows` parts, rounded down to hundredths; 3 rows give 33.33 each,
 * which add up to 99.99 (the tolerance of the service covers the centavo).
 * @param rows how many parts
 * @returns one share per part
 */
export const splitEvenly = (rows: number): number[] => splitPool(100, rows);

/**
 * Even shares of a pool among `rows` parts, each rounded down to hundredths, the same way as
 * `splitEvenly` does for 100.
 * @param pool what is shared, in percent (two decimals at most)
 * @param rows how many parts
 * @returns one share per part
 */
export const splitPool = (pool: number, rows: number): number[] =>
  Array.from({ length: rows }, () => fromHundredths(Math.floor(toHundredths(pool) / rows)));

/**
 * Even shares of 100 among `rows` parts that add up to exactly 100: each share is rounded down
 * to hundredths and the leftover hundredths go one each to the last parts (3 rows give 33.33,
 * 33.33, 33.34).
 * @param rows how many parts
 * @returns one share per part, in order
 */
export const splitExactly = (rows: number): number[] => {
  if (rows <= 0) return [];
  const base = Math.floor(FULL_HUNDREDTHS / rows);
  const leftover = FULL_HUNDREDTHS - base * rows;
  return Array.from({ length: rows }, (_, index) =>
    fromHundredths(base + (index >= rows - leftover ? 1 : 0)),
  );
};

/**
 * Whether a weight is one the service accepts: a finite number from -100 to 100 with at most
 * two decimals.
 * @param weight the weight in percent
 * @returns true when it can be sent
 */
export const isValidWeight = (weight: number): boolean =>
  Number.isFinite(weight) && weight >= -100 && weight <= 100 && weightFitsHundredths(weight);
