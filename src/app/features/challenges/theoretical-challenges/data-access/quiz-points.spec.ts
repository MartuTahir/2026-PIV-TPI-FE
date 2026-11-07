import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  isWithinSumTolerance,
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

describe('quiz points', () => {
  it('splits the full score exactly, the cents that do not divide going to the last questions', () => {
    expect(points(rebalancePoints([auto(), auto(), auto()], 10000))).toEqual([
      '33,33',
      '33,33',
      '33,34',
    ]);
    const seven = Array.from({ length: 7 }, () => auto());
    expect(points(rebalancePoints(seven, 10000))).toEqual([
      ...Array<string>(3).fill('14,28'),
      ...Array<string>(4).fill('14,29'),
    ]);
  });

  it('moves the cent to the question where the professor typed it', () => {
    expect(points(rebalancePoints([auto(), fixed('33,34'), auto()], 10000))).toEqual([
      '33,33',
      '33,34',
      '33,33',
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

  it('keeps the total exact on a quiz graded on 10', () => {
    expect(points(rebalancePoints([auto(), auto(), auto()], 1000, 'es'))).toEqual([
      '3,33',
      '3,33',
      '3,34',
    ]);
  });
});
