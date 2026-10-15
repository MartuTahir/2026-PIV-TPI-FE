import { RubricWeights } from './rubric-authoring.models';
import { normalizeRubricWeights, rescaleRubricWeightsForDisplay } from './rubric-weights';

describe('rubric weights', () => {
  const weights = (
    correctness: number,
    performance: number,
    complexity: number,
    style: number,
  ): RubricWeights => ({ correctness, performance, complexity, style });
  const sum = (value: RubricWeights): number =>
    value.correctness + value.performance + value.complexity + value.style;

  describe('normalizeRubricWeights', () => {
    it('splits equal weights evenly', () => {
      expect(normalizeRubricWeights(weights(100, 100, 100, 100))).toEqual(weights(25, 25, 25, 25));
    });

    it('closes the rounding on 100 with the largest remainders', () => {
      const result = normalizeRubricWeights(weights(60, 20, 20, 20));

      expect(result).toEqual(weights(50, 17, 17, 16));
      expect(sum(result!)).toBe(100);
    });

    it('keeps correctness 100 with the rest at 0 valid', () => {
      expect(normalizeRubricWeights(weights(35, 0, 0, 0))).toEqual(weights(100, 0, 0, 0));
    });

    it('always adds up to exactly 100 with integers', () => {
      for (const raw of [weights(5, 10, 15, 20), weights(95, 5, 5, 5), weights(1, 1, 1, 0)]) {
        const result = normalizeRubricWeights(raw)!;

        expect(sum(result)).toBe(100);
        expect(Object.values(result).every(Number.isInteger)).toBe(true);
      }
    });

    it('cannot normalize when every weight is 0', () => {
      expect(normalizeRubricWeights(weights(0, 0, 0, 0))).toBeNull();
    });
  });

  describe('rescaleRubricWeightsForDisplay', () => {
    it('shows equal stored weights full', () => {
      expect(rescaleRubricWeightsForDisplay(weights(25, 25, 25, 25))).toEqual(
        weights(100, 100, 100, 100),
      );
    });

    it('keeps the proportion with the biggest weight at 100', () => {
      expect(rescaleRubricWeightsForDisplay(weights(50, 25, 25, 0))).toEqual(
        weights(100, 50, 50, 0),
      );
      expect(rescaleRubricWeightsForDisplay(weights(50, 17, 17, 16))).toEqual(
        weights(100, 34, 34, 32),
      );
    });

    it('leaves all-zero weights untouched', () => {
      expect(rescaleRubricWeightsForDisplay(weights(0, 0, 0, 0))).toEqual(weights(0, 0, 0, 0));
    });
  });
});
