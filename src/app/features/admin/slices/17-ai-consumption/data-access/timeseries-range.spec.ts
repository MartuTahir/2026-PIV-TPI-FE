import { describe, expect, it } from 'vitest';

import {
  defaultRange,
  lastAllowedTo,
  previousRange,
  rangeProblemField,
  validateRange,
} from './timeseries-range';

describe('validateRange', () => {
  it('accepts a range of exactly 12 months, the last day included', () => {
    expect(validateRange('2025-10-12', '2026-10-11')).toBeNull();
  });

  it('rejects a range one day longer than 12 months', () => {
    expect(validateRange('2025-10-12', '2026-10-12')).toBe('tooLong');
  });

  it('clamps the end of the month like the server does', () => {
    // 2024-02-29 plus 12 months is 2025-02-28 (no 29th), so the last allowed day is 2025-02-27.
    expect(lastAllowedTo('2024-02-29')).toBe('2025-02-27');
    expect(validateRange('2024-02-29', '2025-02-27')).toBeNull();
    expect(validateRange('2024-02-29', '2025-02-28')).toBe('tooLong');
  });

  it('accepts a single day', () => {
    expect(validateRange('2026-10-01', '2026-10-01')).toBeNull();
  });

  it('rejects a range that ends before it starts', () => {
    expect(validateRange('2026-10-02', '2026-10-01')).toBe('fromAfterTo');
  });

  it('asks for both dates', () => {
    expect(validateRange('', '2026-10-01')).toBe('missing');
    expect(validateRange('2026-10-01', '')).toBe('missing');
  });

  it('rejects dates that do not exist', () => {
    expect(validateRange('2026-02-30', '2026-03-01')).toBe('invalidDate');
    expect(validateRange('2026-13-01', '2026-12-01')).toBe('invalidDate');
    expect(validateRange('01/10/2026', '2026-10-02')).toBe('invalidDate');
  });

  it('rejects years outside 2000-2100', () => {
    expect(validateRange('1999-12-31', '2000-01-10')).toBe('yearOutOfRange');
    expect(validateRange('2100-12-01', '2101-01-01')).toBe('yearOutOfRange');
  });
});

describe('lastAllowedTo', () => {
  it('is null for an invalid start', () => {
    expect(lastAllowedTo('2026-02-30')).toBeNull();
  });
});

describe('defaultRange', () => {
  it('covers the last three calendar months up to today, in UTC', () => {
    expect(defaultRange(new Date('2026-10-12T15:00:00Z'))).toEqual({
      from: '2026-08-01',
      to: '2026-10-12',
    });
  });

  it('takes the date in UTC, not in the browser time zone', () => {
    // 01:00 UTC on the 12th is still the 11th in Buenos Aires; the server counts the 12th.
    expect(defaultRange(new Date('2026-10-12T01:00:00Z')).to).toBe('2026-10-12');
  });

  it('goes back across the year', () => {
    expect(defaultRange(new Date('2026-01-15T12:00:00Z'))).toEqual({
      from: '2025-11-01',
      to: '2026-01-15',
    });
  });

  it('always fits in the 12-month limit', () => {
    const { from, to } = defaultRange(new Date('2026-03-31T12:00:00Z'));
    expect(validateRange(from, to)).toBeNull();
  });
});

describe('rangeProblemField', () => {
  it('points at the date that is missing, unreadable or out of the years', () => {
    expect(rangeProblemField('', '2026-10-01', 'missing')).toBe('from');
    expect(rangeProblemField('2026-10-01', '', 'missing')).toBe('to');
    expect(rangeProblemField('2026-02-30', '2026-03-01', 'invalidDate')).toBe('from');
    expect(rangeProblemField('2026-03-01', '2026-02-30', 'invalidDate')).toBe('to');
    expect(rangeProblemField('1999-12-31', '2000-01-10', 'yearOutOfRange')).toBe('from');
    expect(rangeProblemField('2100-12-01', '2101-01-01', 'yearOutOfRange')).toBe('to');
  });

  it('shows a reversed or too long range on "Hasta", the date usually moved to fix it', () => {
    expect(rangeProblemField('2026-10-02', '2026-10-01', 'fromAfterTo')).toBe('to');
    expect(rangeProblemField('2025-10-12', '2026-10-12', 'tooLong')).toBe('to');
  });
});

describe('previousRange', () => {
  it('is the range of the same length that ends the day before', () => {
    expect(previousRange('2026-08-01', '2026-10-12')).toEqual({
      from: '2026-05-20',
      to: '2026-07-31',
    });
    expect(previousRange('2026-10-05', '2026-10-05')).toEqual({
      from: '2026-10-04',
      to: '2026-10-04',
    });
  });

  it('crosses a 29th of February with the same number of days', () => {
    expect(previousRange('2025-03-01', '2026-02-28')).toEqual({
      from: '2024-03-01',
      to: '2025-02-28',
    });
  });

  it('is null for an invalid range or one that would start before 2000', () => {
    expect(previousRange('2026-10-02', '2026-10-01')).toBeNull();
    expect(previousRange('2000-01-01', '2000-01-10')).toBeNull();
  });
});
