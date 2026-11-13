import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  isWithinSumTolerance,
  pointsChoices,
  pointsFormatProblem,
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
  it('offers 20 steps of 5 points on the scale of 100, up to the most the question may take', () => {
    // Three questions, none fixed: 10000 - 2 cents kept for the other two.
    const choices = pointsChoices(null, 9998, 3333, 100);
    expect(choices.filter(cents => cents % 500 === 0)).toHaveLength(19);
    expect(choices[0]).toBe(500);
    expect(choices.at(-1)).toBe(9500);
    expect(choices).toContain(3333);
  });

  it('offers 20 steps of 0,50 on the scale of 10, and no more than 21 values in all', () => {
    expect(pointsChoices(null, 1000, 0, 10)).toEqual([
      50, 100, 150, 200, 250, 300, 333, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900,
      950, 1000,
    ]);
    expect(pointsChoices(null, 10000, 0, 100)).toHaveLength(21);
  });

  it('offers the usual shares of the full score, written in the scale of the quiz', () => {
    // 33,33 % is 3333 cents of 100 and 333 of 10: a third is never offered rounded to 33,33 on 10.
    expect(pointsChoices(null, 10000, 0, 100)).toEqual(
      expect.arrayContaining([1000, 2000, 2500, 3333, 5000, 7500, 10000]),
    );
    expect(pointsChoices(null, 1000, 0, 10)).toEqual(
      expect.arrayContaining([100, 200, 250, 333, 500, 750, 1000]),
    );
  });

  it('offers the even share only when it fits under the maximum', () => {
    expect(pointsChoices(null, 40, 3334, 100)).toEqual([]);
    expect(pointsChoices(null, 3400, 3334, 100)).toContain(3334);
    expect(pointsChoices(null, 3000, 3334, 100)).not.toContain(3334);
  });

  it('keeps the current value even when it is off the list', () => {
    const choices = pointsChoices(1234, 9998, 3333, 100);
    expect(choices).toContain(1234);
    expect(choices).toEqual([...choices].sort((a, b) => a - b));
  });

  it('does not repeat a value the list already has', () => {
    const choices = pointsChoices(5000, 9998, 3333, 100);
    expect(new Set(choices).size).toBe(choices.length);
    expect(choices).toContain(5000);
    expect(pointsChoices(null, 1000, 0, 10).filter(cents => cents === 250)).toHaveLength(1);
  });

  it('lowers the maximum when another question is fixed', () => {
    // Another question fixed at 50,00 and two free ones: 10000 - 5000 - 2 = 4998.
    const choices = pointsChoices(null, 4998, 2500, 100);
    expect(choices.at(-1)).toBe(4500);
    expect(choices).not.toContain(5000);
  });
});

describe('pointsFormatProblem', () => {
  it('tells an empty, a malformed and a non positive points text apart', () => {
    expect(pointsFormatProblem('')).toBe('empty');
    expect(pointsFormatProblem('   ')).toBe('empty');
    expect(pointsFormatProblem('abc')).toBe('invalid');
    expect(pointsFormatProblem('12,345')).toBe('invalid');
    expect(pointsFormatProblem('0')).toBe('notPositive');
    expect(pointsFormatProblem('-3')).toBe('notPositive');
  });

  it('accepts a positive amount with a comma or a dot and up to 2 decimals', () => {
    expect(pointsFormatProblem('12,25')).toBeNull();
    expect(pointsFormatProblem('12.5')).toBeNull();
    expect(pointsFormatProblem('2')).toBeNull();
  });
});

describe('quiz points', () => {
  it('splits evenly while keeping rounded shares from exceeding the full score', () => {
    expect(points(rebalancePoints([auto(), auto(), auto()], 10000))).toEqual([
      '33,33',
      '33,33',
      '33,33',
    ]);
    const seven = Array.from({ length: 7 }, () => auto());
    expect(points(rebalancePoints(seven, 10000))).toEqual([
      '14,29',
      '14,29',
      '14,29',
      '14,29',
      '14,28',
      '14,28',
      '14,28',
    ]);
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

  it('rejects every overshoot, including 100,01 with 3 questions', () => {
    expect(within(10001, 3)).toBe(false);
    expect(within(10002, 6)).toBe(false);
    expect(within(10003, 7)).toBe(false);
  });

  it('caps the tolerance at 0,05 from 10 questions on', () => {
    expect(within(9995, 10)).toBe(true);
    expect(within(9994, 10)).toBe(false);
    expect(within(10005, 20)).toBe(false);
    expect(within(10006, 20)).toBe(false);
  });

  it('accepts the exact total and a small shortfall only', () => {
    expect(within(10000, 1)).toBe(true);
    expect(within(10001, 3)).toBe(false);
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
