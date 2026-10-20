/**
 * Weight rules of every rubric editor. They are stricter than llm-service, which takes any
 * number above 0 and up to 100: the teacher writes whole percentages, so a total of exactly 100
 * never depends on rounding. Everything the editors accept, the backend accepts too.
 */

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 100;
/** What the weights of a rubric must add up to, with or without decimals. */
export const WEIGHT_TOTAL = 100;

/** Why a weight is rejected. */
export type WeightError = 'required' | 'notInteger' | 'outOfRange';

/**
 * @param weight the typed weight, or null when the field is empty
 * @returns why the weight is rejected, or null when it is a whole number from 1 to 100
 */
export function weightError(weight: number | null | undefined): WeightError | null {
  if (weight === null || weight === undefined || Number.isNaN(weight)) {
    return 'required';
  }
  if (!Number.isInteger(weight)) {
    return 'notInteger';
  }
  return weight < MIN_WEIGHT || weight > MAX_WEIGHT ? 'outOfRange' : null;
}

/**
 * @param dimensions the dimensions of a rubric, each with its weight
 * @returns their total, how much is missing to 100 (negative when it goes over) and whether every
 *   weight is valid and they add up to exactly 100. An empty rubric is never valid.
 */
export function weightTotal(dimensions: readonly { weight?: number | null }[]): {
  total: number;
  missing: number;
  valid: boolean;
} {
  const weights = dimensions.map(dimension => dimension.weight ?? 0);
  // Rounded so an invalid decimal weight still shows a readable total (33.3 + 33.3 + 33.4).
  const total = Math.round(weights.reduce((sum, weight) => sum + weight, 0) * 100) / 100;
  return {
    total,
    missing: Math.round((WEIGHT_TOTAL - total) * 100) / 100,
    valid:
      dimensions.length > 0 &&
      dimensions.every(dimension => weightError(dimension.weight) === null) &&
      total === WEIGHT_TOTAL,
  };
}
