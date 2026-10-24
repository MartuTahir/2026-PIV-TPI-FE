import { RelativeTimeUnit, formatRelativeTime, relativeTimeParts } from './relative-time';

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;

describe('relativeTimeParts', () => {
  it('returns null for a distance that is not a finite number', () => {
    expect(relativeTimeParts(Number.NaN)).toBeNull();
    expect(relativeTimeParts(Number.POSITIVE_INFINITY)).toBeNull();
    expect(relativeTimeParts(Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it('writes the past as a negative count and the future as a positive one', () => {
    expect(relativeTimeParts(-5 * MINUTE)).toEqual({ value: -5, unit: 'minute' });
    expect(relativeTimeParts(5 * MINUTE)).toEqual({ value: 5, unit: 'minute' });
  });

  it('keeps the sign of a past distance of zero, so it reads "ago" and not "in"', () => {
    const parts = relativeTimeParts(-0, { smallestUnit: 'minute' });

    expect(parts?.unit).toBe('minute');
    expect(Object.is(parts?.value, -0)).toBe(true);
    expect(Object.is(relativeTimeParts(0, { smallestUnit: 'minute' })?.value, 0)).toBe(true);
  });

  it('picks the coarsest unit that fits', () => {
    expect(relativeTimeParts(-30)).toEqual({ value: -30, unit: 'second' });
    expect(relativeTimeParts(-90 * MINUTE)).toEqual({ value: -2, unit: 'hour' });
    expect(relativeTimeParts(-2 * DAY)).toEqual({ value: -2, unit: 'day' });
    expect(relativeTimeParts(-14 * DAY)).toEqual({ value: -2, unit: 'week' });
    expect(relativeTimeParts(-90 * DAY)).toEqual({ value: -3, unit: 'month' });
    expect(relativeTimeParts(-400 * DAY)).toEqual({ value: -1, unit: 'year' });
  });

  const BOUNDARIES: readonly (readonly [number, number, RelativeTimeUnit])[] = [
    [59 * MINUTE, 59, 'minute'],
    [HOUR, 1, 'hour'],
    [23.6 * HOUR, 24, 'hour'],
    [DAY, 1, 'day'],
    [3.4 * DAY, 3, 'day'],
  ];

  for (const [seconds, count, unit] of BOUNDARIES) {
    it(`boundary_${seconds}Seconds_resolvesTo_${count}${unit}`, () => {
      expect(relativeTimeParts(-seconds, { smallestUnit: 'minute', largestUnit: 'day' })).toEqual({
        value: -count,
        unit,
      });
    });
  }

  it('lets only the smallest unit round down to zero', () => {
    expect(relativeTimeParts(-10, { smallestUnit: 'minute' })).toEqual({
      value: -0,
      unit: 'minute',
    });
    expect(relativeTimeParts(-(HOUR + 1), { smallestUnit: 'minute' })).toEqual({
      value: -1,
      unit: 'hour',
    });
  });

  it('never goes below the smallest unit', () => {
    expect(relativeTimeParts(-20, { smallestUnit: 'minute' })?.unit).toBe('minute');
  });

  it('never goes above the largest unit, counting in it however long the distance is', () => {
    expect(relativeTimeParts(-400 * DAY, { largestUnit: 'day' })).toEqual({
      value: -400,
      unit: 'day',
    });
  });
});

describe('formatRelativeTime', () => {
  it('writes the past in Spanish with the count spelled out', () => {
    expect(formatRelativeTime({ value: -1, unit: 'day' }, 'es')).toBe('hace 1 día');
    expect(formatRelativeTime({ value: -3, unit: 'day' }, 'es')).toBe('hace 3 días');
  });

  it('uses the short words when asked', () => {
    expect(formatRelativeTime({ value: -5, unit: 'minute' }, 'es', 'short')).toBe('hace 5 min');
    expect(formatRelativeTime({ value: -2, unit: 'hour' }, 'es', 'short')).toBe('hace 2 h');
  });

  it('reads a past of zero as "ago", not "in"', () => {
    expect(formatRelativeTime({ value: -0, unit: 'minute' }, 'es', 'short')).toBe('hace 0 min');
  });

  it('writes the future', () => {
    expect(formatRelativeTime({ value: 2, unit: 'hour' }, 'es')).toBe('dentro de 2 horas');
  });

  it('follows the language it is given', () => {
    expect(formatRelativeTime({ value: -3, unit: 'day' }, 'en-US')).toBe('3 days ago');
    expect(formatRelativeTime({ value: -3, unit: 'day' }, 'en')).toBe('3 days ago');
    expect(formatRelativeTime({ value: -3, unit: 'day' }, 'es')).toBe('hace 3 días');
  });

  it('falls back to the platform language for a locale it cannot format', () => {
    expect(formatRelativeTime({ value: -3, unit: 'day' }, 'xx-not-a-locale')).toBe('hace 3 días');
    expect(formatRelativeTime({ value: -3, unit: 'day' }, '')).toBe('hace 3 días');
  });
});
