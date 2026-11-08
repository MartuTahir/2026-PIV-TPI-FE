import { describe, expect, it } from 'vitest';

import { REASON_MAX_LENGTH, parseQuality, readGradeDraft } from './grade-adjustment.rules';

describe('parseQuality', () => {
  it('reads a grade from 0 to 100 with up to two decimals', () => {
    expect(parseQuality('0')).toBe(0);
    expect(parseQuality('100')).toBe(100);
    expect(parseQuality(' 72.5 ')).toBe(72.5);
    expect(parseQuality('80.05')).toBe(80.05);
  });

  it('reads a comma as a decimal point', () => {
    expect(parseQuality('72,5')).toBe(72.5);
  });

  it('rejects what the back would reject instead of rounding it', () => {
    expect(parseQuality('')).toBeNull();
    expect(parseQuality('80.005')).toBeNull();
    expect(parseQuality('101')).toBeNull();
    expect(parseQuality('100.01')).toBeNull();
    expect(parseQuality('-1')).toBeNull();
    expect(parseQuality('abc')).toBeNull();
    expect(parseQuality('1e2')).toBeNull();
    expect(parseQuality('80.')).toBeNull();
  });
});

describe('readGradeDraft', () => {
  it('is "do not adjust" while both fields are empty or blank', () => {
    expect(readGradeDraft('', '')).toEqual({
      touched: false,
      change: null,
      qualityProblem: null,
      reasonProblem: null,
    });
    expect(readGradeDraft('  ', '\n ').touched).toBe(false);
  });

  it('gives the trimmed change when the grade and the reason are valid', () => {
    expect(readGradeDraft(' 80,5 ', '  Compila.  ')).toEqual({
      touched: true,
      change: { quality: 80.5, reason: 'Compila.' },
      qualityProblem: null,
      reasonProblem: null,
    });
  });

  it('accepts a grade without reason, sending it empty for the back to fill in', () => {
    expect(readGradeDraft('80', '')).toEqual({
      touched: true,
      change: { quality: 80, reason: '' },
      qualityProblem: null,
      reasonProblem: null,
    });
    expect(readGradeDraft('80', '  \n ').change).toEqual({ quality: 80, reason: '' });
  });

  it('demands the grade when only the reason is typed', () => {
    const draft = readGradeDraft('', 'Solo el motivo');

    expect(draft.change).toBeNull();
    expect(draft.qualityProblem).toBe('required');
  });

  it('flags an invalid grade and a reason over the limit', () => {
    expect(readGradeDraft('101', 'Motivo').qualityProblem).toBe('invalid');
    const long = 'x'.repeat(REASON_MAX_LENGTH + 1);
    expect(readGradeDraft('80', long).reasonProblem).toBe('tooLong');
    expect(readGradeDraft('80', 'x'.repeat(REASON_MAX_LENGTH)).change).not.toBeNull();
  });

  it('counts Unicode characters, as the back does', () => {
    const emojis = '😀'.repeat(REASON_MAX_LENGTH);

    expect(readGradeDraft('80', emojis).reasonProblem).toBeNull();
  });

  it('sends the waiver of the minimums only when it is checked', () => {
    expect(readGradeDraft('80', 'Motivo', true).change).toEqual({
      quality: 80,
      reason: 'Motivo',
      minimumsWaived: true,
    });
    expect(readGradeDraft('80', 'Motivo', false).change).toEqual({ quality: 80, reason: 'Motivo' });
  });

  it('waives the minimums without reason too', () => {
    expect(readGradeDraft('80', '', true).change).toEqual({
      quality: 80,
      reason: '',
      minimumsWaived: true,
    });
  });
});
