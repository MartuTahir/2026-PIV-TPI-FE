import { TestCard } from '../cards/test-card.model';

import {
  computeTotals,
  effectivePercentage,
  MAX_TESTS,
  methodsCount,
  splitEvenly,
  totalsLimitErrors,
} from './grading-totals';

/**
 * Builds a card with neutral defaults; each test overrides only what it checks.
 * @param overrides fields that differ from the defaults
 * @returns a complete test card
 */
function card(overrides: Partial<TestCard> = {}): TestCard {
  return {
    uid: 'uid-1',
    typeId: 'methods',
    name: 'Prueba 1',
    id: 'prueba-1',
    idEdited: false,
    points: null,
    scoring: 'proportional',
    visibility: 'tests',
    className: 'ar.edu.utn.Foo',
    methods: ['testOne'],
    collapsed: false,
    ...overrides,
  };
}

describe('splitEvenly', () => {
  it('gives every card the same weight, 100 divided by the count rounded to 2 decimals', () => {
    expect(splitEvenly(1)).toEqual([100]);
    expect(splitEvenly(2)).toEqual([50, 50]);
    expect(splitEvenly(3)).toEqual([33.33, 33.33, 33.33]);
    expect(splitEvenly(7)).toEqual(Array.from({ length: 7 }, () => 14.29));
    expect(splitEvenly(MAX_TESTS)).toEqual(Array.from({ length: MAX_TESTS }, () => 1));
  });

  it('shows in each card the same number as its effective percentage', () => {
    for (const n of [1, 2, 3, 6, 7, 33, MAX_TESTS]) {
      const weights = splitEvenly(n) ?? [];
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      for (const weight of weights) {
        expect(effectivePercentage(weight, total)).toBe(weight);
      }
    }
  });

  it('returns null for 0, for non-integers and for more than the tests cap', () => {
    expect(splitEvenly(0)).toBeNull();
    expect(splitEvenly(1.5)).toBeNull();
    expect(splitEvenly(MAX_TESTS + 1)).toBeNull();
  });
});

describe('effectivePercentage', () => {
  it('is weight / total * 100 rounded to 2 decimals', () => {
    expect(effectivePercentage(1, 3)).toBe(33.33);
    expect(effectivePercentage(2, 3)).toBe(66.67);
    expect(effectivePercentage(1, 7)).toBe(14.29);
    expect(effectivePercentage(50, 100)).toBe(50);
    expect(effectivePercentage(0.5, 1.5)).toBe(33.33);
  });

  it('is null without a weight or without a positive total', () => {
    expect(effectivePercentage(null, 3)).toBeNull();
    expect(effectivePercentage(NaN, 3)).toBeNull();
    expect(effectivePercentage(1, 0)).toBeNull();
    expect(effectivePercentage(1, NaN)).toBeNull();
  });
});

describe('methodsCount', () => {
  it('ignores whole-class cards', () => {
    const cards = [
      card({ methods: ['a', 'b'] }),
      card({ typeId: 'class', methods: ['leftover'] }),
      card({ methods: ['c'] }),
    ];

    expect(methodsCount(cards)).toBe(3);
  });
});

describe('computeTotals', () => {
  it('counts tests, methods, classes and points (null counts 0)', () => {
    const cards = [
      card({ points: 30, methods: ['a', 'b'] }),
      card({ typeId: 'class', points: null, methods: [] }),
      card({ points: 40, className: '', methods: ['c'] }),
      card({ points: NaN }),
    ];

    expect(computeTotals(cards)).toEqual({ tests: 4, methods: 4, classes: 3, points: 70 });
  });
});

describe('totalsLimitErrors', () => {
  it('flags more than 500 methods or more than 500 classes', () => {
    expect(totalsLimitErrors({ tests: 1, methods: 500, classes: 500, points: 0 })).toEqual([]);
    expect(totalsLimitErrors({ tests: 1, methods: 501, classes: 501, points: 0 })).toEqual([
      'tooManyMethods',
      'tooManyClasses',
    ]);
  });
});
