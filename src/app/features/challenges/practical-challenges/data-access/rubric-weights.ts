import { RUBRIC_DIMENSIONS, RubricWeights } from './rubric-authoring.models';

/** Sum the weights sent to the backend must reach. */
export const RUBRIC_WEIGHT_TOTAL = 100;

/**
 * Normalizes relative weights to integers from 0 to 100 that add up to exactly
 * 100, using the largest remainder (Hamilton) method: every dimension gets the
 * floor of its share and the missing points go to the biggest fractional parts,
 * ties resolved in dimension order. A zero weight stays zero.
 * @param raw relative weights, as positioned on the sliders
 * @returns the normalized weights, or null when every weight is 0
 */
export function normalizeRubricWeights(
  raw: RubricWeights,
  applicable = RUBRIC_DIMENSIONS,
): RubricWeights | null {
  const values = RUBRIC_DIMENSIONS.map(dimension =>
    applicable.includes(dimension) ? Math.max(0, Math.round(raw[dimension])) : 0,
  );
  const sum = values.reduce((total, value) => total + value, 0);
  if (sum === 0) {
    return null;
  }

  // Integer arithmetic keeps the remainders exact: share = value * 100 / sum.
  const shares = values.map((value, index) => ({
    index,
    points: Math.floor((value * RUBRIC_WEIGHT_TOTAL) / sum),
    remainder: (value * RUBRIC_WEIGHT_TOTAL) % sum,
  }));
  const missing = RUBRIC_WEIGHT_TOTAL - shares.reduce((total, share) => total + share.points, 0);
  [...shares]
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
    .slice(0, missing)
    .forEach(share => share.points++);

  return {
    correctness: shares[0].points,
    performance: shares[1].points,
    complexity: shares[2].points,
    style: shares[3].points,
  };
}

/**
 * Rescales stored weights so the biggest one reads 100 and the others keep
 * their proportion, to show the sliders full.
 *
 * DISPLAY ONLY. The backend stores weights that add up to 100, so on reopening
 * they would look half empty (25/25/25/25). The rescale keeps the PROPORTION,
 * not the absolute values, and is never persisted: saving normalizes whatever
 * the sliders hold back to a sum of 100 with {@link normalizeRubricWeights}.
 * @param weights stored weights
 * @returns the weights to position the sliders at; unchanged when all are 0
 */
export function rescaleRubricWeightsForDisplay(weights: RubricWeights): RubricWeights {
  const max = Math.max(...RUBRIC_DIMENSIONS.map(dimension => weights[dimension]));
  if (max <= 0) {
    return weights;
  }
  const scale = (value: number): number => Math.round((value * RUBRIC_WEIGHT_TOTAL) / max);
  return {
    correctness: scale(weights.correctness),
    performance: scale(weights.performance),
    complexity: scale(weights.complexity),
    style: scale(weights.style),
  };
}
