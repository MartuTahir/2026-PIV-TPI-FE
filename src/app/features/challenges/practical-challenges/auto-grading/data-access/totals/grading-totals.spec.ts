import { TestCard } from '../cards/test-card.model';

import {
  computeTotals,
  methodsCount,
  splitEvenly,
  totalsLimitErrors,
  totalsStatus,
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
  it('always sums 100 with differences of at most 1', () => {
    for (const n of [1, 2, 3, 7, 33, 100]) {
      const points: number[] = splitEvenly(n) ?? [];

      expect(points.length).toBe(n);
      expect(points.reduce((sum, value) => sum + value, 0)).toBe(100);
      expect(Math.max(...points) - Math.min(...points)).toBeLessThanOrEqual(1);
      expect(points.every(Number.isInteger)).toBe(true);
    }
  });

  it('gives the extra points to the first cards', () => {
    expect(splitEvenly(3)).toEqual([34, 33, 33]);
    expect(splitEvenly(7)).toEqual([15, 15, 14, 14, 14, 14, 14]);
    expect(splitEvenly(1)).toEqual([100]);
    expect(splitEvenly(100)).toEqual(Array.from({ length: 100 }, () => 1));
  });

  it('returns null for 0 and for more than 100 cards', () => {
    expect(splitEvenly(0)).toBeNull();
    expect(splitEvenly(101)).toBeNull();
  });
});

describe('totalsStatus', () => {
  it('reports what is missing, complete or over', () => {
    expect(totalsStatus(90)).toEqual({ kind: 'missing', amount: 10 });
    expect(totalsStatus(100)).toEqual({ kind: 'complete', amount: 0 });
    expect(totalsStatus(120)).toEqual({ kind: 'over', amount: 20 });
    expect(totalsStatus(NaN)).toEqual({ kind: 'missing', amount: 100 });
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
