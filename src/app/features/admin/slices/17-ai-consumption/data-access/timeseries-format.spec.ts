import { describe, expect, it } from 'vitest';

import { TimeseriesPoint } from './ai-consumption-timeseries.models';
import {
  formatUsd,
  formatUtcDate,
  hasNoConsumption,
  isZeroUsd,
  periodLabel,
  toChartValue,
} from './timeseries-format';

function point(overrides: Partial<TimeseriesPoint> = {}): TimeseriesPoint {
  return {
    periodStart: '2026-10-01',
    periodEnd: '2026-10-01',
    costUsd: '0.0000',
    calls: 0,
    tokensIn: 0,
    tokensOut: 0,
    isPartial: false,
    ...overrides,
  };
}

describe('formatUsd', () => {
  it('groups the integer part and keeps two decimals at least', () => {
    expect(formatUsd('1234.5000', 'es-AR')).toBe('US$ 1.234,50');
    expect(formatUsd('1.8000', 'es-AR')).toBe('US$ 1,80');
    expect(formatUsd('16', 'es-AR')).toBe('US$ 16,00');
  });

  it('keeps every significant decimal the server sent', () => {
    expect(formatUsd('0.1234', 'es-AR')).toBe('US$ 0,1234');
    expect(formatUsd('2.0500', 'es-AR')).toBe('US$ 2,05');
  });

  it('does not lose precision on amounts a number cannot hold exactly', () => {
    expect(formatUsd('98765432109876.1234', 'es-AR')).toBe('US$ 98.765.432.109.876,1234');
  });

  it('rounds half up to a fixed number of decimals, on the text', () => {
    expect(formatUsd('2.6786', 'es-AR', 2)).toBe('US$ 2,68');
    expect(formatUsd('2.913', 'es-AR', 2)).toBe('US$ 2,91');
    expect(formatUsd('0.995', 'es-AR', 2)).toBe('US$ 1,00');
    expect(formatUsd('9999.9950', 'es-AR', 2)).toBe('US$ 10.000,00');
    expect(formatUsd('0.0040', 'es-AR', 2)).toBe('US$ 0,00');
  });

  it('pads to a fixed number of decimals so a column lines up', () => {
    expect(formatUsd('1.8', 'es-AR', 4)).toBe('US$ 1,8000');
    expect(formatUsd('16', 'es-AR', 4)).toBe('US$ 16,0000');
  });

  it('follows the locale separators', () => {
    expect(formatUsd('1234.5000', 'en')).toBe('US$ 1,234.50');
  });

  it('shows an unexpected text as it came', () => {
    expect(formatUsd('n/a', 'es-AR')).toBe('n/a');
  });
});

describe('isZeroUsd', () => {
  it('reads zero from the text', () => {
    expect(isZeroUsd('0.0000')).toBe(true);
    expect(isZeroUsd('0')).toBe(true);
    expect(isZeroUsd('0.0001')).toBe(false);
  });
});

describe('toChartValue', () => {
  it('turns the amount into a number only for the bar', () => {
    expect(toChartValue('3.2000')).toBe(3.2);
    expect(toChartValue('n/a')).toBe(0);
  });
});

describe('formatUtcDate', () => {
  it('shows the date the server sent, without shifting it to the browser time zone', () => {
    // new Date('2026-10-01') read in UTC-3 would be the 30th of September.
    expect(formatUtcDate('2026-10-01', 'es-AR')).toBe('01/10/2026');
    expect(formatUtcDate('2026-01-01', 'es-AR')).toBe('01/01/2026');
  });

  it('shows an unexpected text as it came', () => {
    expect(formatUtcDate('pronto', 'es-AR')).toBe('pronto');
  });
});

describe('periodLabel', () => {
  it('labels a day or a week by its first day', () => {
    expect(periodLabel(point({ periodStart: '2026-09-28' }), 'week', 'es-AR')).toBe('28/09');
    expect(periodLabel(point({ periodStart: '2026-10-01' }), 'day', 'es-AR')).toBe('01/10');
  });

  it('labels a month by its name and year, in UTC', () => {
    const label = periodLabel(point({ periodStart: '2026-10-01' }), 'month', 'es-AR');
    expect(label).toMatch(/oct/i);
    expect(label).toContain('2026');
  });
});

describe('hasNoConsumption', () => {
  it('is true when every period is zero', () => {
    expect(hasNoConsumption([point(), point({ periodStart: '2026-10-02' })])).toBe(true);
  });

  it('is true for an empty list', () => {
    expect(hasNoConsumption([])).toBe(true);
  });

  it('is false as soon as one period has calls or cost', () => {
    expect(hasNoConsumption([point(), point({ calls: 1 })])).toBe(false);
    expect(hasNoConsumption([point(), point({ costUsd: '0.0001' })])).toBe(false);
  });
});
