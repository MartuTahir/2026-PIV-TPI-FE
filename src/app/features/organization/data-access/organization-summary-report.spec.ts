import {
  ORGANIZATION_SUMMARY_MAX_DAYS,
  defaultSummaryPeriod,
  isoDay,
  summaryCourseOf,
  summaryPeriodProblem,
} from './organization-summary-report';

describe('organization summary report', () => {
  const today = new Date(2026, 10, 7);

  describe('isoDay', () => {
    it('formats a day as YYYY-MM-DD with two digits', () => {
      expect(isoDay(new Date(2026, 0, 5))).toBe('2026-01-05');
    });
  });

  describe('defaultSummaryPeriod', () => {
    it('covers the last thirty days, today included', () => {
      expect(defaultSummaryPeriod(today)).toEqual({ from: '2026-10-09', to: '2026-11-07' });
    });
  });

  describe('summaryPeriodProblem', () => {
    it('accepts a period that ends today', () => {
      expect(summaryPeriodProblem({ from: '2026-10-09', to: '2026-11-07' }, today)).toBeNull();
    });

    it('asks for both dates', () => {
      expect(summaryPeriodProblem({ from: '', to: '2026-11-07' }, today)).toBe('required');
    });

    it('refuses a period that ends before it starts', () => {
      expect(summaryPeriodProblem({ from: '2026-11-07', to: '2026-10-09' }, today)).toBe(
        'inverted',
      );
    });

    it('refuses a period that ends in the future', () => {
      expect(summaryPeriodProblem({ from: '2026-10-09', to: '2026-11-08' }, today)).toBe('future');
    });

    it('accepts exactly the largest period and refuses one day more', () => {
      const from = new Date(2026, 10, 7 - (ORGANIZATION_SUMMARY_MAX_DAYS - 1));
      expect(summaryPeriodProblem({ from: isoDay(from), to: '2026-11-07' }, today)).toBeNull();

      const tooLong = new Date(2026, 10, 7 - ORGANIZATION_SUMMARY_MAX_DAYS);
      expect(summaryPeriodProblem({ from: isoDay(tooLong), to: '2026-11-07' }, today)).toBe(
        'tooLong',
      );
    });
  });

  describe('summaryCourseOf', () => {
    it('keeps the id, the status and the planned dates of the cohort', () => {
      const course = summaryCourseOf({
        id: 'c-1',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-10',
        endDate: '2026-12-15',
      });

      expect(course).toEqual({
        id: 'c-1',
        name: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-10',
        endDate: '2026-12-15',
      });
    });
  });
});
