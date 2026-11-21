import type { EChartsOption } from 'echarts';

import { PLATFORM_TIME_ZONE } from '../../../core/format/platform-time-zone';
import { I18nPort } from '../../../core/i18n';
import { plainNumber } from './casino-room-display';
import {
  CasinoBalanceGranularity,
  CasinoBalancePoint,
  CasinoDateRange,
  CasinoSummary,
} from './casino.models';

/** The periods of the summary of the bank tab. */
export type CasinoPeriod = 'today' | 'week' | 'course';

export const CASINO_PERIODS: readonly CasinoPeriod[] = ['today', 'week', 'course'];

/** What the summary and the balance chart ask for one period. */
export interface CasinoPeriodQuery {
  readonly range: CasinoDateRange;
  readonly granularity: CasinoBalanceGranularity;
}

/** The day of an instant in Argentina, as tpi-market reads `from` and `to` (`YYYY-MM-DD`). */
export function argentinaDate(at: Date): string {
  // en-CA writes the date as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PLATFORM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/**
 * The days and the granularity of a period, in Argentina: "Hoy" is today hour by hour, "Esta
 * semana" every day from Monday to today, and "Todo el curso" every day with no limit (the summary
 * then covers the whole course and the chart starts on the first movement of the bank).
 */
export function periodQuery(period: CasinoPeriod, now: Date): CasinoPeriodQuery {
  const today = argentinaDate(now);
  if (period === 'today') return { range: { from: today, to: today }, granularity: 'HOUR' };
  if (period === 'week') return { range: { from: mondayOf(today), to: today }, granularity: 'DAY' };
  return { range: {}, granularity: 'DAY' };
}

/** Monday of the week of a `YYYY-MM-DD` day (weeks start on Monday, as the weekly refill). */
function mondayOf(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  const sinceMonday = (utc.getUTCDay() + 6) % 7;
  utc.setUTCDate(utc.getUTCDate() - sinceMonday);
  return utc.toISOString().slice(0, 10);
}

/**
 * The label of a point on the axis, in Argentina: the hour ("14 h") for a day, the weekday ("lun")
 * for this week, and the date ("16/11") for the whole course.
 */
export function pointLabel(
  point: CasinoBalancePoint,
  period: CasinoPeriod,
  locale: string,
): string {
  const start = new Date(point.periodStart);
  if (period === 'today') {
    const hour = new Intl.DateTimeFormat('en-GB', {
      timeZone: PLATFORM_TIME_ZONE,
      hour: '2-digit',
      hour12: false,
    }).format(start);
    return `${Number(hour) % 24} h`;
  }
  const format: Intl.DateTimeFormatOptions =
    period === 'week'
      ? { timeZone: PLATFORM_TIME_ZONE, weekday: 'short' }
      : { timeZone: PLATFORM_TIME_ZONE, day: '2-digit', month: '2-digit' };
  return new Intl.DateTimeFormat(locale, format).format(start).replace('.', '');
}

/**
 * What the students did with the casino in the period, in words: whether they took away more coins
 * than they put in (the casino created them) or the other way round.
 */
export function summarySentence(
  summary: CasinoSummary,
  period: CasinoPeriod,
  i18n: I18nPort,
): string {
  const when = i18n.t(`casino.summary.period.${period}`);
  const net = summary.totalPayouts - summary.totalBuyIns;
  if (net === 0) return i18n.t('casino.summary.sentence.even', { when });
  const coins = coinsText(Math.abs(net), i18n);
  return i18n.t(`casino.summary.sentence.${net > 0 ? 'created' : 'removed'}`, { when, coins });
}

/** Rounds per session, rounded; none without sessions. */
export function roundsPerSession(summary: CasinoSummary): number | null {
  return summary.sessionCount > 0 ? Math.round(summary.roundCount / summary.sessionCount) : null;
}

/** The words of the chart, already translated, so the options stay free of the i18n service. */
export interface BalanceChartLabels {
  readonly balance: string;
  readonly budget: string;
  /** "4.620 monedas". */
  readonly coins: (value: number) => string;
}

/**
 * The balance of the bank as a line, with the budget as a dashed line when there is one. The axis
 * labels come from {@link pointLabel}; the last point closes now.
 */
export function balanceChartOptions(
  points: readonly CasinoBalancePoint[],
  axis: readonly string[],
  budget: number | null,
  labels: BalanceChartLabels,
): EChartsOption {
  const values = points.map(point => point.balance);
  const all = budget === null ? values : [...values, budget];
  const low = Math.min(...all);
  const high = Math.max(...all);
  // Some room above and below, so a flat line does not sit on the edge.
  const pad = Math.max(1, Math.round((high - low) * 0.1));
  return {
    animation: false,
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (params: unknown): string => {
        const first = (Array.isArray(params) ? params[0] : params) as { dataIndex: number };
        const point = points[first.dataIndex];
        return point ? `${axis[first.dataIndex]}<br/>${labels.coins(point.balance)}` : '';
      },
      backgroundColor: 'var(--tpi-surface)',
      borderColor: 'var(--tpi-border)',
      textStyle: { color: 'var(--tpi-text)' },
    },
    xAxis: {
      type: 'category',
      data: [...axis],
      boundaryGap: false,
      axisLine: { lineStyle: { color: 'var(--tpi-border)' } },
      axisTick: { show: false },
      axisLabel: { color: 'var(--tpi-text-secondary)', hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      min: Math.max(0, low - pad),
      max: high + pad,
      axisLabel: { color: 'var(--tpi-text-secondary)' },
      splitLine: { lineStyle: { color: 'var(--tpi-border)', type: 'dashed', opacity: 0.5 } },
    },
    series: [
      {
        id: 'casino-bank-balance',
        name: labels.balance,
        type: 'line',
        showSymbol: points.length <= 1,
        lineStyle: { width: 2.5, color: 'var(--tpi-primary)' },
        itemStyle: { color: 'var(--tpi-primary)' },
        areaStyle: { color: 'var(--tpi-primary)', opacity: 0.12 },
        data: values,
        ...(budget === null
          ? {}
          : {
              markLine: {
                silent: true,
                symbol: 'none',
                label: { show: false },
                lineStyle: { color: 'var(--tpi-text-secondary)', type: 'dashed', width: 1.5 },
                data: [{ yAxis: budget, name: labels.budget }],
              },
            }),
      },
    ],
  };
}

function coinsText(value: number, i18n: I18nPort): string {
  return value === 1
    ? i18n.t('casino.summary.coinOne')
    : i18n.t('casino.summary.coinMany', { count: plainNumber(i18n, value) });
}
