import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './relative-time';

describe('formatRelativeTime', () => {
  const reference = new Date('2026-10-24T12:00:00Z');

  describe('error and edge input cases', () => {
    it('returns empty string for null, undefined, or empty string', () => {
      expect(formatRelativeTime(null)).toBe('');
      expect(formatRelativeTime(undefined)).toBe('');
      expect(formatRelativeTime('')).toBe('');
    });

    it('returns empty string for invalid date representations', () => {
      expect(formatRelativeTime('not-a-date')).toBe('');
      expect(formatRelativeTime(NaN)).toBe('');
      expect(formatRelativeTime(new Date('invalid'))).toBe('');
    });

    it('caps future dates to 0 seconds (handles clock skew gracefully)', () => {
      const slightlyFuture = new Date('2026-10-24T12:00:15Z');
      expect(formatRelativeTime(slightlyFuture, { now: reference, locale: 'es' })).toBe('ahora');
      expect(formatRelativeTime(slightlyFuture, { now: reference, locale: 'en' })).toBe('now');
    });
  });

  describe('Spanish formatting (locale: "es")', () => {
    it('formats seconds (< 60s) as "ahora"', () => {
      const thirtySecAgo = new Date(reference.getTime() - 30 * 1000);
      expect(formatRelativeTime(thirtySecAgo, { now: reference, locale: 'es' })).toBe('ahora');
    });

    it('formats minutes', () => {
      const oneMinAgo = new Date(reference.getTime() - 60 * 1000);
      const fiveMinAgo = new Date(reference.getTime() - 5 * 60 * 1000);

      expect(formatRelativeTime(oneMinAgo, { now: reference, locale: 'es' })).toBe('hace 1 minuto');
      expect(formatRelativeTime(fiveMinAgo, { now: reference, locale: 'es' })).toBe(
        'hace 5 minutos',
      );
    });

    it('formats hours', () => {
      const oneHourAgo = new Date(reference.getTime() - 3600 * 1000);
      const threeHoursAgo = new Date(reference.getTime() - 3 * 3600 * 1000);

      expect(formatRelativeTime(oneHourAgo, { now: reference, locale: 'es' })).toBe('hace 1 hora');
      expect(formatRelativeTime(threeHoursAgo, { now: reference, locale: 'es' })).toBe(
        'hace 3 horas',
      );
    });

    it('formats days (linguistic "ayer" vs "hace X días")', () => {
      const oneDayAgo = new Date(reference.getTime() - 24 * 3600 * 1000);
      const threeDaysAgo = new Date(reference.getTime() - 3 * 24 * 3600 * 1000);

      expect(formatRelativeTime(oneDayAgo, { now: reference, locale: 'es' })).toBe('ayer');
      expect(formatRelativeTime(threeDaysAgo, { now: reference, locale: 'es' })).toBe(
        'hace 3 días',
      );
    });

    it('formats weeks', () => {
      const twoWeeksAgo = new Date(reference.getTime() - 14 * 24 * 3600 * 1000);
      expect(formatRelativeTime(twoWeeksAgo, { now: reference, locale: 'es' })).toBe(
        'hace 2 semanas',
      );
    });

    it('formats months', () => {
      const twoMonthsAgo = new Date(reference.getTime() - 65 * 24 * 3600 * 1000);
      expect(formatRelativeTime(twoMonthsAgo, { now: reference, locale: 'es' })).toBe(
        'hace 2 meses',
      );
    });

    it('formats years (linguistic "el año pasado" and "hace X años")', () => {
      const oneYearAgo = new Date(reference.getTime() - 400 * 24 * 3600 * 1000);
      const twoYearsAgo = new Date(reference.getTime() - 750 * 24 * 3600 * 1000);
      expect(formatRelativeTime(oneYearAgo, { now: reference, locale: 'es' })).toBe(
        'el año pasado',
      );
      expect(formatRelativeTime(twoYearsAgo, { now: reference, locale: 'es' })).toBe('hace 2 años');
    });
  });

  describe('English formatting (locale: "en")', () => {
    it('formats seconds (< 60s) as "now"', () => {
      const fortySecAgo = new Date(reference.getTime() - 40 * 1000);
      expect(formatRelativeTime(fortySecAgo, { now: reference, locale: 'en' })).toBe('now');
    });

    it('formats minutes', () => {
      const oneMinAgo = new Date(reference.getTime() - 60 * 1000);
      const tenMinAgo = new Date(reference.getTime() - 10 * 60 * 1000);

      expect(formatRelativeTime(oneMinAgo, { now: reference, locale: 'en' })).toBe('1 minute ago');
      expect(formatRelativeTime(tenMinAgo, { now: reference, locale: 'en' })).toBe(
        '10 minutes ago',
      );
    });

    it('formats hours', () => {
      const twoHoursAgo = new Date(reference.getTime() - 2 * 3600 * 1000);
      expect(formatRelativeTime(twoHoursAgo, { now: reference, locale: 'en' })).toBe('2 hours ago');
    });

    it('formats days ("yesterday" and "X days ago")', () => {
      const oneDayAgo = new Date(reference.getTime() - 24 * 3600 * 1000);
      const fourDaysAgo = new Date(reference.getTime() - 4 * 24 * 3600 * 1000);

      expect(formatRelativeTime(oneDayAgo, { now: reference, locale: 'en' })).toBe('yesterday');
      expect(formatRelativeTime(fourDaysAgo, { now: reference, locale: 'en' })).toBe('4 days ago');
    });
  });

  describe('input types', () => {
    it('accepts ISO strings, epoch milliseconds and Date objects', () => {
      const iso = '2026-10-24T11:00:00Z';
      const epoch = Date.parse(iso);
      const dateObj = new Date(iso);

      expect(formatRelativeTime(iso, { now: reference, locale: 'es' })).toBe('hace 1 hora');
      expect(formatRelativeTime(epoch, { now: reference, locale: 'es' })).toBe('hace 1 hora');
      expect(formatRelativeTime(dateObj, { now: reference, locale: 'es' })).toBe('hace 1 hora');
    });
  });

  describe('fallback on invalid locale', () => {
    it('falls back to default Spanish without throwing', () => {
      const oneHourAgo = new Date(reference.getTime() - 3600 * 1000);
      expect(formatRelativeTime(oneHourAgo, { now: reference, locale: 'invalid-locale-!!!' })).toBe(
        'hace 1 hora',
      );
    });
  });
});
