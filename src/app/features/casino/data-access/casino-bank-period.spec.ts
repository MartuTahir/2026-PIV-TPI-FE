import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import {
  argentinaDate,
  balanceChartOptions,
  periodQuery,
  pointLabel,
  roundsPerSession,
  summarySentence,
} from './casino-bank-period';
import { CasinoBalancePoint, CasinoSummary } from './casino.models';

const SUMMARY: CasinoSummary = {
  totalBuyIns: 1000,
  totalPayouts: 1380,
  netIssuance: 380,
  sessionCount: 96,
  roundCount: 1184,
};

const point = (periodStart: string, balance = 100): CasinoBalancePoint => ({
  periodStart,
  at: periodStart,
  balance,
});

describe('casino bank period rules', () => {
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  it('takes the day in Argentina, not in UTC', () => {
    // 01:30 UTC on Saturday is still Friday 22:30 in Argentina.
    expect(argentinaDate(new Date('2026-11-21T01:30:00Z'))).toBe('2026-11-20');
    expect(argentinaDate(new Date('2026-11-21T03:00:00Z'))).toBe('2026-11-21');
  });

  it('asks today hour by hour, this week from Monday day by day, and the course without days', () => {
    const friday = new Date('2026-11-20T17:20:00Z');
    expect(periodQuery('today', friday)).toEqual({
      range: { from: '2026-11-20', to: '2026-11-20' },
      granularity: 'HOUR',
    });
    expect(periodQuery('week', friday)).toEqual({
      range: { from: '2026-11-16', to: '2026-11-20' },
      granularity: 'DAY',
    });
    expect(periodQuery('course', friday)).toEqual({ range: {}, granularity: 'DAY' });
  });

  it('starts the week on Monday, also on a Sunday night and on Monday itself', () => {
    // Sunday 22 at 23:00 in Argentina is already Monday in UTC.
    expect(periodQuery('week', new Date('2026-11-23T02:00:00Z')).range.from).toBe('2026-11-16');
    expect(periodQuery('week', new Date('2026-11-16T12:00:00Z')).range.from).toBe('2026-11-16');
  });

  it('labels the axis with the hour, the weekday or the date, in Argentina', () => {
    // 17:00 UTC is 14 h in Argentina; 03:00 UTC is midnight.
    expect(pointLabel(point('2026-11-20T17:00:00Z'), 'today', 'es-AR')).toBe('14 h');
    expect(pointLabel(point('2026-11-16T03:00:00Z'), 'week', 'es-AR')).toBe('lun');
    expect(pointLabel(point('2026-11-16T03:00:00Z'), 'course', 'es-AR')).toBe('16/11');
  });

  it('tells in words whether the casino created coins, took them out, or neither', () => {
    expect(summarySentence(SUMMARY, 'week', i18n)).toBe(
      'Esta semana, los alumnos se llevaron 380 monedas más de las que pusieron: el casino creó esas monedas.',
    );
    expect(summarySentence({ ...SUMMARY, totalPayouts: 999 }, 'today', i18n)).toBe(
      'Hoy, los alumnos pusieron 1 moneda más de las que se llevaron: el casino sacó esas monedas de circulación.',
    );
    expect(summarySentence({ ...SUMMARY, totalPayouts: 1000 }, 'course', i18n)).toBe(
      'En todo el curso, los alumnos se llevaron lo mismo que pusieron.',
    );
  });

  it('counts rounds per session, and none without sessions', () => {
    expect(roundsPerSession(SUMMARY)).toBe(12);
    expect(roundsPerSession({ ...SUMMARY, sessionCount: 0 })).toBeNull();
  });

  it('draws the balance with the budget as a dashed line, and leaves the budget out without a bank', () => {
    const points = [point('2026-11-16T03:00:00Z', 5000), point('2026-11-17T03:00:00Z', 4810)];
    const labels = {
      balance: 'Saldo',
      budget: 'Presupuesto',
      coins: (v: number): string => `${v}`,
    };
    const withBudget = balanceChartOptions(points, ['lun', 'mar'], 5000, labels);
    const series = (withBudget.series as { data: number[]; markLine?: unknown }[])[0];
    expect(series.data).toEqual([5000, 4810]);
    expect(series.markLine).toBeDefined();
    expect((withBudget.xAxis as { data: string[] }).data).toEqual(['lun', 'mar']);

    const noBudget = balanceChartOptions(points, ['lun', 'mar'], null, labels);
    expect((noBudget.series as { markLine?: unknown }[])[0].markLine).toBeUndefined();
  });
});
