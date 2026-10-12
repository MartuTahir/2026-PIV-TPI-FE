import {
  CEILING_CRITICAL_PCT,
  CEILING_WARNING_PCT,
  barValueOf,
  ceilingLevelOf,
} from './ceiling-level';

describe('thresholds of the monthly ceiling', () => {
  it('warns from 70 % and turns critical from 90 %', () => {
    // GIVEN the thresholds the Backoffice agreed on
    // WHEN they are read
    // THEN
    expect(CEILING_WARNING_PCT).toBe(70);
    expect(CEILING_CRITICAL_PCT).toBe(90);
  });
});

describe('ceilingLevelOf', () => {
  it('is ok below 70 %', () => {
    // GIVEN usage under the warning threshold
    // WHEN the level is read
    // THEN
    expect(ceilingLevelOf('0.00')).toBe('ok');
    expect(ceilingLevelOf('25.50')).toBe('ok');
    expect(ceilingLevelOf('69.99')).toBe('ok');
  });

  it('warns from exactly 70 % up to 89.99 %', () => {
    // GIVEN usage on and above the warning border
    // WHEN
    // THEN
    expect(ceilingLevelOf('70.00')).toBe('warning');
    expect(ceilingLevelOf('80')).toBe('warning');
    expect(ceilingLevelOf('89.99')).toBe('warning');
  });

  it('is critical from exactly 90 %, also when the ceiling is already exceeded', () => {
    // GIVEN usage on and above the critical border
    // WHEN
    // THEN
    expect(ceilingLevelOf('90.00')).toBe('critical');
    expect(ceilingLevelOf('100.00')).toBe('critical');
    expect(ceilingLevelOf('135.40')).toBe('critical');
  });

  it('is unknown when the service sends no usable percentage', () => {
    // GIVEN nothing, or text that is not a number
    // WHEN
    // THEN
    expect(ceilingLevelOf(null)).toBe('unknown');
    expect(ceilingLevelOf(undefined)).toBe('unknown');
    expect(ceilingLevelOf('')).toBe('unknown');
    expect(ceilingLevelOf('n/a')).toBe('unknown');
  });
});

describe('barValueOf', () => {
  it('draws the usage as sent, up to the full bar', () => {
    // GIVEN usage inside the ceiling
    // WHEN the bar is filled
    // THEN
    expect(barValueOf('0.00')).toBe(0);
    expect(barValueOf('42.50')).toBe(42.5);
    expect(barValueOf('100.00')).toBe(100);
  });

  it('never overflows the bar when the ceiling is exceeded', () => {
    // GIVEN usage over the ceiling
    // WHEN
    // THEN
    expect(barValueOf('135.40')).toBe(100);
  });

  it('draws an empty bar when there is no usable percentage', () => {
    // GIVEN no usable value, or a negative one
    // WHEN
    // THEN
    expect(barValueOf(null)).toBe(0);
    expect(barValueOf('n/a')).toBe(0);
    expect(barValueOf('-5.00')).toBe(0);
  });
});
