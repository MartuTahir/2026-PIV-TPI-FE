import { describe, expect, it } from 'vitest';

import {
  formatWeight,
  isValidWeight,
  round2,
  splitEvenly,
  splitExactly,
  splitPool,
  sumHundredths,
  sumsToHundred,
  weightChoices,
} from './weight-choices';

describe('weight choices', () => {
  describe('weightChoices', () => {
    it('offers multiples of 5 and the even shares of 100 among the rows, highest first', () => {
      const values = weightChoices({ rows: 3, allowNegative: false, current: null });
      expect(values.slice(0, 4)).toEqual([100, 95, 90, 85]);
      expect(values).toContain(50);
      expect(values).toContain(33.33);
      expect(values).toContain(0);
      expect(values).not.toContain(-5);
      expect([...values].sort((a, b) => b - a)).toEqual(values);
    });

    it('includes the shares for 2 to rows parts, rounded to two decimals', () => {
      const values = weightChoices({ rows: 8, allowNegative: false, current: null });
      expect(values).toEqual(expect.arrayContaining([50, 33.33, 25, 20, 16.67, 14.29, 12.5]));
    });

    it('adds the negatives of every positive value when allowNegative is set', () => {
      const values = weightChoices({ rows: 3, allowNegative: true, current: null });
      expect(values).toEqual(expect.arrayContaining([-5, -33.33, -100, 0]));
      expect(values.filter(v => v === 0)).toHaveLength(1);
    });

    it('adds the current value when the list does not have it, once', () => {
      const values = weightChoices({ rows: 3, allowNegative: false, current: 33.34 });
      expect(values.filter(v => v === 33.34)).toHaveLength(1);
      expect(values[0]).toBe(100);
    });

    it('does not duplicate a current value the list already has', () => {
      const values = weightChoices({ rows: 3, allowNegative: false, current: 50 });
      expect(values.filter(v => v === 50)).toHaveLength(1);
    });

    it('offers no even shares when there is only one row', () => {
      const values = weightChoices({ rows: 1, allowNegative: false, current: null });
      expect(values).not.toContain(33.33);
      expect(values).toContain(100);
    });
  });

  describe('sumsToHundred', () => {
    it('accepts the even shares of 100 in three parts', () => {
      expect(sumsToHundred([33.33, 33.33, 33.33])).toBe(true);
      expect(sumsToHundred([33.33, 33.33, 33.34])).toBe(true);
    });

    it('accepts a sum up to 0.05 away from 100 and rejects more', () => {
      expect(sumsToHundred([99.95])).toBe(true);
      expect(sumsToHundred([100.05])).toBe(true);
      expect(sumsToHundred([99.9])).toBe(false);
      expect(sumsToHundred([100.1])).toBe(false);
    });

    it('does not fail on float noise', () => {
      expect(sumsToHundred([0.1, 0.2, 99.7])).toBe(true);
    });
  });

  describe('sumHundredths', () => {
    it('adds in hundredths, exact for two decimals', () => {
      expect(sumHundredths([33.33, 33.33, 33.34])).toBe(10_000);
    });
  });

  describe('round2', () => {
    it('rounds to two decimals', () => {
      expect(round2(100 / 3)).toBe(33.33);
      expect(round2(12.5)).toBe(12.5);
    });
  });

  describe('formatWeight', () => {
    it('uses a comma and drops trailing zeros', () => {
      expect(formatWeight(33.33)).toBe('33,33');
      expect(formatWeight(12.5)).toBe('12,5');
      expect(formatWeight(50)).toBe('50');
      expect(formatWeight(-25)).toBe('-25');
    });
  });

  describe('splitEvenly', () => {
    it('gives each part the share rounded down to hundredths', () => {
      expect(splitEvenly(3)).toEqual([33.33, 33.33, 33.33]);
      expect(splitEvenly(4)).toEqual([25, 25, 25, 25]);
    });

    it('shares any pool the same way, rounded down to hundredths', () => {
      expect(splitPool(40, 2)).toEqual([20, 20]);
      expect(splitPool(66.67, 3)).toEqual([22.22, 22.22, 22.22]);
    });
  });

  describe('splitExactly', () => {
    it('adds the leftover hundredths to the last parts, so the sum is exactly 100', () => {
      expect(splitExactly(3)).toEqual([33.33, 33.33, 33.34]);
      expect(splitExactly(7)).toEqual([14.28, 14.28, 14.28, 14.29, 14.29, 14.29, 14.29]);
      expect(sumHundredths(splitExactly(7))).toBe(10_000);
    });

    it('returns nothing without rows', () => {
      expect(splitExactly(0)).toEqual([]);
    });
  });

  describe('isValidWeight', () => {
    it('accepts decimals with at most two places in -100..100', () => {
      expect(isValidWeight(33.33)).toBe(true);
      expect(isValidWeight(-25)).toBe(true);
      expect(isValidWeight(100)).toBe(true);
    });

    it('rejects out of range, more than two decimals and non-numbers', () => {
      expect(isValidWeight(100.01)).toBe(false);
      expect(isValidWeight(-101)).toBe(false);
      expect(isValidWeight(33.333)).toBe(false);
      expect(isValidWeight(Number.NaN)).toBe(false);
    });
  });
});
