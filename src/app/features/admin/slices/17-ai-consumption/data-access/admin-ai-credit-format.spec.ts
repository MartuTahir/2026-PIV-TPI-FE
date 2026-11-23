import { describe, expect, it } from 'vitest';

import { costIsUnpriced, creditUsdText } from './admin-ai-credit-format';
import { CourseCreditCosts } from './admin-ai-credit.models';

describe('admin-ai-credit-format', () => {
  describe('creditUsdText', () => {
    it('whenAmountHasUsdString_formatsWithLocale', () => {
      // GIVEN & WHEN
      const formatted = creditUsdText({ usd: '12.5000' }, 'en-US', 'N/A');

      // THEN
      expect(formatted).toContain('12.50');
    });

    it('whenAmountIsRawString_formatsWithLocale', () => {
      // GIVEN & WHEN
      const formatted = creditUsdText('25.0000', 'en-US', 'N/A');

      // THEN
      expect(formatted).toContain('25');
    });

    it('whenAmountIsNullOrMissing_returnsFallback', () => {
      // GIVEN & WHEN
      const nullResult = creditUsdText(null, 'en-US', 'N/A');
      const undefinedResult = creditUsdText(undefined, 'en-US', 'N/A');
      const emptyResult = creditUsdText({ usd: '' }, 'en-US', 'N/A');

      // THEN
      expect(nullResult).toBe('N/A');
      expect(undefinedResult).toBe('N/A');
      expect(emptyResult).toBe('N/A');
    });
  });

  describe('costIsUnpriced', () => {
    const costs = (costUsd: string | null, knownCostUsd: string): CourseCreditCosts => ({
      costUsd,
      knownCostUsd,
      reportedAttempts: 1,
      estimatedCostAttempts: 0,
      unknownCostAttempts: costUsd === null ? 1 : 0,
    });

    it('whenTheCostIsNullAndNothingWasPriced_returnsTrue', () => {
      // GIVEN a group whose only attempt used a model without a price
      const unpriced = costs(null, '0.00000000');

      // WHEN & THEN
      expect(costIsUnpriced(unpriced)).toBe(true);
    });

    it('whenTheCostIsNullButPartOfItIsKnown_returnsFalse', () => {
      // GIVEN a group with one priced attempt and one without a price
      const partial = costs(null, '0.06010000');

      // WHEN & THEN: the known part is still worth showing, marked incomplete
      expect(costIsUnpriced(partial)).toBe(false);
    });

    it('whenTheServiceSentACostOfZero_returnsFalse', () => {
      // GIVEN a cost the service did price, at zero
      const free = costs('0.00000000', '0.00000000');

      // WHEN & THEN: a real zero stays a zero
      expect(costIsUnpriced(free)).toBe(false);
    });
  });
});
