import { describe, expect, it } from 'vitest';

import { averageUsd, percentChange, sumUsd } from './usd-math';

describe('sumUsd', () => {
  it('adds the exact decimals of every period', () => {
    expect(sumUsd(['1.8000', '3.2000'])).toBe('5.0000');
    expect(sumUsd(['0.1', '0.2'])).toBe('0.3000');
  });

  it('does not lose precision on amounts a number cannot hold exactly', () => {
    expect(sumUsd(['98765432109876.1234', '0.0001'])).toBe('98765432109876.1235');
  });

  it('is zero for no periods and ignores a text that is not a decimal', () => {
    expect(sumUsd([])).toBe('0.0000');
    expect(sumUsd(['1.5000', 'n/a'])).toBe('1.5000');
  });
});

describe('averageUsd', () => {
  it('divides the total by the count, rounded half up to four decimals', () => {
    expect(averageUsd('5.0000', 412)).toBe('0.0121');
    expect(averageUsd('1.0000', 3)).toBe('0.3333');
    expect(averageUsd('2.0000', 3)).toBe('0.6667');
  });

  it('is null without calls', () => {
    expect(averageUsd('5.0000', 0)).toBeNull();
  });
});

describe('percentChange', () => {
  it('compares against the previous amount', () => {
    expect(percentChange('5.0000', '4.0000')).toBe(25);
    expect(percentChange('3.0000', '4.0000')).toBe(-25);
  });

  it('is null when there is nothing to compare against', () => {
    expect(percentChange('5.0000', '0.0000')).toBeNull();
    expect(percentChange('5.0000', 'n/a')).toBeNull();
  });
});
