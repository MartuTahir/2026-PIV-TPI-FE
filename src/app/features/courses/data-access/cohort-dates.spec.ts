import { addDaysIso, addHoursTime, addMonthsIso, formatDisplayDate } from './cohort-dates';

describe('cohort-dates', () => {
  describe('formatDisplayDate', () => {
    it('formats an ISO date as dd/mm/yyyy', () => {
      expect(formatDisplayDate('2027-03-05')).toBe('05/03/2027');
    });

    it('returns an empty string for empty or invalid input', () => {
      expect(formatDisplayDate('')).toBe('');
      expect(formatDisplayDate('05/03/2027')).toBe('');
    });
  });

  describe('addHoursTime', () => {
    it('adds hours to a 24-hour time and stops at 23:59', () => {
      expect(addHoursTime('08:30', 2)).toBe('10:30');
      expect(addHoursTime('22:15', 2)).toBe('23:59');
      expect(addHoursTime('', 2)).toBe('');
    });
  });

  describe('addDaysIso', () => {
    it('adds days across months and years', () => {
      expect(addDaysIso('2027-03-15', 7)).toBe('2027-03-22');
      expect(addDaysIso('2027-12-28', 7)).toBe('2028-01-04');
    });

    it('returns an empty string for an invalid date', () => {
      expect(addDaysIso('', 7)).toBe('');
    });
  });

  describe('addMonthsIso', () => {
    it('adds months within the same year and across years', () => {
      expect(addMonthsIso('2027-03-15', 6)).toBe('2027-09-15');
      expect(addMonthsIso('2027-08-01', 6)).toBe('2028-02-01');
    });

    it('clamps the day to the last day of the target month', () => {
      expect(addMonthsIso('2027-08-31', 6)).toBe('2028-02-29');
      expect(addMonthsIso('2026-08-31', 6)).toBe('2027-02-28');
    });

    it('returns an empty string for an invalid date', () => {
      expect(addMonthsIso('', 6)).toBe('');
    });
  });

  describe('addDaysIso', () => {
    it('adds days within the same month and across months/years', () => {
      expect(addDaysIso('2026-10-31', 1)).toBe('2026-11-01');
      expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
      expect(addDaysIso('2026-03-10', 5)).toBe('2026-03-15');
    });

    it('returns an empty string for an invalid date', () => {
      expect(addDaysIso('', 1)).toBe('');
    });
  });
});
