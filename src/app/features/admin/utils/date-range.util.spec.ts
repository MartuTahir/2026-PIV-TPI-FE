import { nowLocalDateTime, todayIsoDate, weekAgoIsoDate } from './date-range.util';

describe('date-range.util', () => {
  const sample = new Date(2026, 0, 5, 8, 7, 0);

  it('todayIsoDate_lateYearMonthDay_padsToTwoDigits', () => {
    // GIVEN a single-digit month and day
    const now = new Date(2026, 0, 5, 23, 59);

    // WHEN
    const iso = todayIsoDate(now);

    // THEN
    expect(iso).toBe('2026-01-05');
  });

  it('todayIsoDate_regularInstant_returnsTheLocalDate', () => {
    // GIVEN / WHEN / THEN
    expect(todayIsoDate(sample)).toBe('2026-01-05');
  });

  it('weekAgoIsoDate_givenInstant_returnsSevenDaysBeforeInIso', () => {
    // GIVEN / WHEN / THEN
    expect(weekAgoIsoDate(sample)).toBe('2025-12-29');
    expect(weekAgoIsoDate(new Date(2026, 2, 3))).toBe('2026-02-24');
  });

  it('nowLocalDateTime_givenInstant_returnsTheLocalDateTimeToTheMinute', () => {
    // GIVEN / WHEN / THEN
    expect(nowLocalDateTime(sample)).toBe('2026-01-05T08:07');
  });
});
