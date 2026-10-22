import { describe, expect, it } from 'vitest';

import {
  courseAiCoversMinimum,
  courseAiCumulativeCosts,
  courseAiAllocation,
  courseAiDefaultRange,
  courseAiRangeError,
} from './course-ai-consumption.models';

describe('course AI input validation', () => {
  it('uses the UTC month even when the browser date is still the previous month', () => {
    expect(courseAiDefaultRange(new Date('2026-10-31T23:30:00-03:00'))).toEqual({
      from: '2026-11-01',
      to: '2026-11-01',
    });
  });

  it.each(['', '2026-02-30', '2026-13-01', '1999-01-01', '2101-01-01', '2026-1-01'])(
    'rejects invalid calendar date %s',
    date => {
      expect(courseAiRangeError(date, '2026-12-31')).toBe('invalidDate');
    },
  );

  it('accepts leap day and 366 inclusive days but rejects 367', () => {
    expect(courseAiRangeError('2024-01-01', '2024-12-31')).toBeNull();
    expect(courseAiRangeError('2024-01-01', '2025-01-01')).toBe('rangeTooLong');
    expect(courseAiRangeError('2024-02-29', '2024-02-29')).toBeNull();
    expect(courseAiRangeError('2026-10-02', '2026-10-01')).toBe('reversedRange');
  });

  it.each([
    ['0', '0.0000'],
    ['0001,25', '1.2500'],
    [' 12.1234 ', '12.1234'],
    ['9007199254740993.0001', '9007199254740993.0001'],
  ])('normalizes %s exactly', (value, expected) => {
    expect(courseAiAllocation(value)).toBe(expected);
  });

  it.each(['-1', '1.00001', '1e3', '1,000.00', '', 'NaN', 'Infinity', '1.'])(
    'rejects invalid amount %s',
    value => {
      expect(courseAiAllocation(value)).toBeNull();
    },
  );
});

describe('course cost accumulation', () => {
  it('preserves provider precision beyond four decimal places', () => {
    expect(courseAiCumulativeCosts(['0.00000001', '0.00009999', '1.0000'])).toEqual([
      '0.00000001',
      '0.00010000',
      '1.00010000',
    ]);
  });
  it('never silently skips an unrecognized amount', () => {
    expect(courseAiCumulativeCosts(['1.00', 'unknown', '2.00'])).toEqual(['1.0000', null, null]);
  });
});

describe('allocation minimum precision', () => {
  it('does not truncate consumed fractions when validating the minimum', () => {
    expect(courseAiCoversMinimum('1.0000', '1.00000001')).toBe(false);
    expect(courseAiCoversMinimum('1.0001', '1.00000001')).toBe(true);
    expect(courseAiCoversMinimum('0.0000', '0.00000000')).toBe(true);
  });
});
