/**
 * The weights of the criteria of an open-answer question keep two decimals, as the back stores
 * them (D24). The question weights of weight-choices.ts keep five: both share their helpers, with
 * the decimals as a parameter.
 */
import { roundTo, splitExactly, withCurrent } from './weight-choices';

/** Decimals a criterion weight keeps. */
const CRITERION_DECIMALS = 2;

/** 100 %, in hundredths. */
const FULL_HUNDREDTHS = 10_000;

/**
 * A criterion weight rounded to two decimals.
 * @param value a weight in percent
 * @returns the same weight with at most two decimals
 */
export const roundCriterionWeight = (value: number): number => roundTo(value, CRITERION_DECIMALS);

/**
 * The shares a criterion weight select offers: multiples of 5 from 5 to 100 and the even shares
 * of 100 among 2 to `rows` parts, all with two decimals, highest first. The `current` value is
 * added when the list does not have it. Zero is never offered: a criterion weighs more than 0.
 * @param options.rows    how many criteria share the 100
 * @param options.current the weight the row holds now, or null
 * @returns the positive values from the highest to the lowest, without duplicates
 */
export const criterionWeightChoices = (options: {
  rows: number;
  current: number | null;
}): number[] => {
  const hundredths = new Set<number>();
  for (let value = 5; value <= 100; value += 5) hundredths.add(value * 100);
  for (let parts = 2; parts <= options.rows; parts++) {
    hundredths.add(Math.round(FULL_HUNDREDTHS / parts));
  }
  const values = [...hundredths].map(each => each / 100);
  return withCurrent(values, options.current, CRITERION_DECIMALS).filter(value => value > 0);
};

/**
 * Even shares of 100 among `rows` criteria that add up to exactly 100, with two decimals: 3 rows
 * give 33.33, 33.33, 33.34.
 * @param rows how many criteria
 * @returns one share per criterion, in order
 */
export const splitCriterionWeights = (rows: number): number[] =>
  splitExactly(rows, CRITERION_DECIMALS);
