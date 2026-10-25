import { describe, expect, it } from 'vitest';

import { formatRelative } from './relative-time';

describe('profile relative-time compatibility before the shared-core migration', () => {
  const now = Date.UTC(2026, 9, 24, 12);

  it.each([
    { seconds: 0, en: 'now', es: 'ahora' },
    { seconds: -59, en: 'now', es: 'ahora' },
    { seconds: 59, en: 'now', es: 'ahora' },
    { seconds: -60, en: '1 minute ago', es: 'hace 1 minuto' },
    { seconds: 60, en: 'in 1 minute', es: 'dentro de 1 minuto' },
    { seconds: -3599, en: '59 minutes ago', es: 'hace 59 minutos' },
    { seconds: 3599, en: 'in 59 minutes', es: 'dentro de 59 minutos' },
    { seconds: -3600, en: '1 hour ago', es: 'hace 1 hora' },
    { seconds: 3600, en: 'in 1 hour', es: 'dentro de 1 hora' },
    { seconds: -5400, en: '1 hour ago', es: 'hace 1 hora' },
    { seconds: 5400, en: 'in 1 hour', es: 'dentro de 1 hora' },
    { seconds: -86399, en: '23 hours ago', es: 'hace 23 horas' },
    { seconds: 86400, en: 'tomorrow', es: 'mañana' },
    { seconds: -86400, en: 'yesterday', es: 'ayer' },
    { seconds: 172800, en: 'in 2 days', es: 'pasado mañana' },
    { seconds: -172800, en: '2 days ago', es: 'anteayer' },
    { seconds: 604799, en: 'in 6 days', es: 'dentro de 6 días' },
    { seconds: 604800, en: 'next week', es: 'la próxima semana' },
    { seconds: -604800, en: 'last week', es: 'la semana pasada' },
    { seconds: 2591999, en: 'in 4 weeks', es: 'dentro de 4 semanas' },
    { seconds: 2592000, en: 'next month', es: 'el próximo mes' },
    { seconds: -2592000, en: 'last month', es: 'el mes pasado' },
    { seconds: 31535999, en: 'in 12 months', es: 'dentro de 12 meses' },
    { seconds: 31536000, en: 'next year', es: 'el próximo año' },
    { seconds: -31536000, en: 'last year', es: 'el año pasado' },
  ])('preserves numeric:auto and truncation at $seconds seconds', ({ seconds, en, es }) => {
    const date = new Date(now + seconds * 1000);
    expect(formatRelative(date, 'en', now)).toBe(en);
    expect(formatRelative(date, 'es', now)).toBe(es);
  });

  it('rounds milliseconds before choosing a unit, including the negative half-second boundary', () => {
    expect(formatRelative(new Date(now + 59500), 'en', now)).toBe('in 1 minute');
    expect(formatRelative(new Date(now - 59500), 'en', now)).toBe('now');
    expect(formatRelative(new Date(now - 59501), 'en', now)).toBe('1 minute ago');
  });

  it('currently renders invalid dates and NaN clocks as now', () => {
    expect(formatRelative(new Date('invalid'), 'en', now)).toBe('now');
    expect(formatRelative(new Date(now), 'es', NaN)).toBe('ahora');
  });

  it('currently throws for infinite clocks', () => {
    expect(() => formatRelative(new Date(now), 'en', Infinity)).toThrow(RangeError);
    expect(() => formatRelative(new Date(now), 'en', -Infinity)).toThrow(RangeError);
  });

  it('currently throws for malformed locales instead of applying a fallback', () => {
    expect(() => formatRelative(new Date(now), 'not_a_locale', now)).toThrow(RangeError);
    expect(() => formatRelative(new Date(now), '', now)).toThrow(RangeError);
  });

  it('lets Intl choose the runtime fallback for an unsupported well-formed locale', () => {
    const expected = new Intl.RelativeTimeFormat('zz-ZZ', { numeric: 'auto' }).format(-1, 'day');
    expect(formatRelative(new Date(now - 86400000), 'zz-ZZ', now)).toBe(expected);
  });
});
