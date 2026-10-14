import { describe, expect, it } from 'vitest';

import { QuizPointsEntry, convertPointsScale, rebalancePoints, toCents } from './quiz-points';

const auto = (pointsInput = ''): QuizPointsEntry => ({ pointsInput, locked: false });
const fixed = (pointsInput: string): QuizPointsEntry => ({ pointsInput, locked: true });
const points = (entries: QuizPointsEntry[]): string[] => entries.map(entry => entry.pointsInput);

describe('quiz points', () => {
  it('splits the full score in equal parts, giving the leftover cents to the first questions', () => {
    expect(points(rebalancePoints([auto(), auto(), auto()], 10000))).toEqual([
      '33,34',
      '33,33',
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

  it('moves fixed values to the new scale keeping their weight and refills the rest', () => {
    expect(points(convertPointsScale([fixed('40'), auto(), auto()], 100, 10))).toEqual([
      '4,00',
      '3,00',
      '3,00',
    ]);
  });
});
