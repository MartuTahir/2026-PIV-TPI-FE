import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  isWithinSumTolerance,
  pointsChoices,
  QuizPointsEntry,
  rebalancePoints,
  sumToleranceCents,
  toCents,
} from './quiz-points';

const auto = (pointsInput = ''): QuizPointsEntry => ({ pointsInput, locked: false });
const fixed = (pointsInput: string): QuizPointsEntry => ({ pointsInput, locked: true });
const points = (entries: QuizPointsEntry[]): string[] => entries.map(entry => entry.pointsInput);

// The points are written in es-AR; without its locale data the result depends on which spec ran first.
beforeAll(() => registerLocaleData(localeEsAr, 'es-AR'));

describe('pointsChoices', () => {
  it('offers every 0,50 up to the most the question may take, and the even share when it fits', () => {
    // Three questions, none fixed: 10000 - 2 cents kept for the other two.
    const choices = pointsChoices(null, 9998, 3333);
    expect(choices).toContain(3333);
    expect(choices[0]).toBe(50);
    expect(choices).toContain(750);
    expect(choices).toContain(1200);
    expect(choices.slice(-2)).toEqual([9900, 9950]);
  });

  it('offers half and whole points on the scale of 10', () => {
    // Four questions out of 10, none fixed: 1000 - 3 cents kept for the other three.
    const choices = pointsChoices(null, 997, 250);
    expect(choices).toEqual(expect.arrayContaining([100, 150, 200, 250, 300]));
    expect(choices.at(-1)).toBe(950);
  });

  it('offers the even share only when it fits under the maximum', () => {
    expect(pointsChoices(null, 40, 3333)).toEqual([]);
    expect(pointsChoices(null, 3400, 3333)).toContain(3333);
    expect(pointsChoices(null, 3000, 3333)).not.toContain(3333);
  });

  it('keeps the current value even when it is off the list', () => {
    const choices = pointsChoices(3334, 9998, 3333);
    expect(choices).toContain(3334);
    expect(choices).toEqual([...choices].sort((a, b) => a - b));
  });

  it('does not repeat a value the list already has', () => {
    const choices = pointsChoices(5000, 9998, 3333);
    expect(new Set(choices).size).toBe(choices.length);
    expect(choices).toContain(5000);
  });

  it('lowers the maximum when another question is fixed', () => {
    // Another question fixed at 50,00 and two free ones: 10000 - 5000 - 2 = 4998.
    const choices = pointsChoices(null, 4998, 2500);
    expect(choices.at(-1)).toBe(4950);
    expect(choices).not.toContain(5000);
  });
});

describe('quiz points', () => {
  it('splits the full score in equal parts rounded to the cent, without forcing the total', () => {
    expect(points(rebalancePoints([auto(), auto(), auto()], 10000))).toEqual([
      '33,33',
      '33,33',
      '33,33',
    ]);
    const seven = Array.from({ length: 7 }, () => auto());
    expect(points(rebalancePoints(seven, 10000))).toEqual(Array(7).fill('14,29'));
  });

  it('keeps the values fixed by hand and splits what is left between the others', () => {
    const result = rebalancePoints([fixed('40'), auto(), auto()], 10000);
    expect(points(result)).toEqual(['40', '30,00', '30,00']);
    expect(result.reduce((sum, entry) => sum + toCents(entry.pointsInput), 0)).toBe(10000);
  });

  it('gives 0 to the automatic questions when the fixed ones already take the whole score', () => {
    expect(points(rebalancePoints([fixed('100'), auto()], 10000))).toEqual(['100', '0,00']);
  });

  it('ignores a fixed value that is not a valid positive number when splitting', () => {
    expect(points(rebalancePoints([fixed('abc'), auto(), auto()], 10000))).toEqual([
      'abc',
      '50,00',
      '50,00',
    ]);
  });

  it('leaves everything as it is when every question is fixed', () => {
    const entries = [fixed('60'), fixed('30')];
    expect(rebalancePoints(entries, 10000)).toEqual(entries);
  });
});

describe('sum tolerance (0,005 per question, up to 0,05)', () => {
  const within = (total: number, questions: number, scale: 10 | 100 = 100): boolean =>
    isWithinSumTolerance(total, scale * 100, questions, scale);

  it('allows half a cent per question, in whole cents', () => {
    expect([1, 2, 3, 6, 7, 10, 20].map(sumToleranceCents)).toEqual([0, 1, 1, 3, 3, 5, 5]);
  });

  it('accepts 3 x 33,33 (99,99) and rejects 99,98 with 3 questions', () => {
    expect(within(9999, 3)).toBe(true);
    expect(within(9998, 3)).toBe(false);
  });

  it('accepts 6 x 16,67 (100,02) and 7 x 14,29 (100,03)', () => {
    expect(within(10002, 6)).toBe(true);
    expect(within(10003, 7)).toBe(true);
    expect(within(10004, 7)).toBe(false);
  });

  it('caps the tolerance at 0,05 from 10 questions on', () => {
    expect(within(9995, 10)).toBe(true);
    expect(within(9994, 10)).toBe(false);
    expect(within(10005, 20)).toBe(true);
    expect(within(10006, 20)).toBe(false);
  });

  it('accepts the exact total and anything inside the tolerance on both sides', () => {
    expect(within(10000, 1)).toBe(true);
    expect(within(10001, 3)).toBe(true);
    expect(within(9999, 1)).toBe(false);
  });

  it('measures the tolerance on 100 when the quiz is graded on 10', () => {
    // On 10, a hundredth missing is a tenth on 100 (10 cents), far above the 1 cent of 3 questions.
    expect(isWithinSumTolerance(999, 1000, 3, 10)).toBe(false);
    expect(isWithinSumTolerance(1000, 1000, 3, 10)).toBe(true);
  });
});

describe('rebalancePoints with many questions (D-G)', () => {
  it('keeps the total exact when equal rounded shares would drift past the tolerance', () => {
    const entries = Array.from({ length: 22 }, () => auto());

    const total = rebalancePoints(entries, 10000, 'es').reduce(
      (sum, entry) => sum + (toCents(entry.pointsInput) ?? 0),
      0,
    );

    expect(total).toBe(10000);
  });

  it('does not hand out leftover cents when the shares already land within the tolerance', () => {
    const entries = Array.from({ length: 3 }, () => auto());

    expect(rebalancePoints(entries, 10000, 'es').map(entry => entry.pointsInput)).toEqual([
      '33,33',
      '33,33',
      '33,33',
    ]);
  });
});
