import { GenericSelectOption } from '@2026-p4-fe/ui';
import { I18nPort } from '../../../core/i18n';
import { RoadmapXpTimeline } from './cohort-progress.models';
import { formatDayText, parseIsoWeek } from './cohort-xp-weeks';

export type XpPeriodUnit = 'week' | 'month' | 'year';

export interface XpPeriodPoint {
  label: string;
  xp: number;
}

const MAX_UNITS = 12;
const KEYS = 'dashboards.course.summary.xp';

/**
 * Builds the options for the first select: Semana, Mes, Año.
 */
export function buildPeriodUnitOptions(i18n: I18nPort): GenericSelectOption[] {
  return [
    { value: 'week', label: i18n.t(`${KEYS}.filters.unitWeek`) },
    { value: 'month', label: i18n.t(`${KEYS}.filters.unitMonth`) },
    { value: 'year', label: i18n.t(`${KEYS}.filters.unitYear`) },
  ];
}

/**
 * Generates options for the second select based on the chosen period unit, today, and cohort startDate.
 * Max 12 entries back, but never older than cohort startDate (if provided).
 */
export function buildTargetOptions(
  unit: XpPeriodUnit,
  todayStr: string,
  cohortStartDateStr: string | undefined,
  i18n: I18nPort,
): GenericSelectOption[] {
  const [currY, currM, currD] = todayStr.split('-').map(Number);
  const startLimit = cohortStartDateStr ? cohortStartDateStr.slice(0, 10) : undefined;

  if (unit === 'year') {
    const minYear = startLimit ? Number(startLimit.slice(0, 4)) : currY - (MAX_UNITS - 1);
    const options: GenericSelectOption[] = [];
    for (let y = currY; y >= currY - (MAX_UNITS - 1) && y >= minYear; y--) {
      options.push({ value: String(y), label: String(y) });
    }
    return options;
  }

  if (unit === 'month') {
    const minMonthStr = startLimit ? startLimit.slice(0, 7) : undefined;
    const options: GenericSelectOption[] = [];
    let curDate = new Date(Date.UTC(currY, currM - 1, 1));
    for (let i = 0; i < MAX_UNITS; i++) {
      const y = curDate.getUTCFullYear();
      const m = curDate.getUTCMonth() + 1;
      const val = `${y}-${String(m).padStart(2, '0')}`;
      if (minMonthStr && val < minMonthStr) {
        break;
      }
      const rawMonthNames: unknown = i18n.t(`${KEYS}.filters.months`);
      let monthName: string | undefined =
        Array.isArray(rawMonthNames) && typeof rawMonthNames[m - 1] === 'string'
          ? (rawMonthNames[m - 1] as string)
          : undefined;
      if (!monthName) {
        const keyedName: string = i18n.t(`${KEYS}.filters.months.${m - 1}`);
        if (keyedName && !keyedName.startsWith('dashboards.')) {
          monthName = keyedName;
        }
      }
      const finalMonthLabel: string = monthName ?? String(m);
      options.push({ value: val, label: `${finalMonthLabel} ${y}` });
      curDate = new Date(Date.UTC(y, m - 2, 1));
    }
    return options;
  }

  // Week unit: last weeks (up to 12 weeks)
  const options: GenericSelectOption[] = [];
  const DAY_MS = 24 * 60 * 60 * 1000;
  const todayDate = new Date(Date.UTC(currY, currM - 1, currD));
  const dayOfWeek = (todayDate.getUTCDay() + 6) % 7; // 0 = Monday, 6 = Sunday
  let currentMonday = new Date(todayDate.getTime() - dayOfWeek * DAY_MS);

  for (let i = 0; i < MAX_UNITS; i++) {
    const mondayStr = currentMonday.toISOString().slice(0, 10);
    const sundayDate = new Date(currentMonday.getTime() + 6 * DAY_MS);
    const sundayStr = sundayDate.toISOString().slice(0, 10);

    if (startLimit && sundayStr < startLimit) {
      break;
    }

    const weekNum = getIsoWeekNumber(currentMonday);
    const fromLabel = `${currentMonday.getUTCDate()}/${currentMonday.getUTCMonth() + 1}`;
    const toLabel = `${sundayDate.getUTCDate()}/${sundayDate.getUTCMonth() + 1}`;
    const label = i18n.t(`${KEYS}.filters.weekFormat`, {
      num: weekNum,
      from: fromLabel,
      to: toLabel,
    });

    options.push({ value: mondayStr, label });
    currentMonday = new Date(currentMonday.getTime() - 7 * DAY_MS);
  }

  return options;
}

/**
 * Calculates ISO 8601 week number.
 */
function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Computes the date range (`from` and `to`) needed to request Roadmap weekly XP for the selected unit & target.
 */
export function getQueryRangeForSelection(
  unit: XpPeriodUnit,
  target: string,
  todayStr: string,
): { from: string; to: string } {
  if (unit === 'year') {
    const y = Number(target);
    const from = `${y}-01-01`;
    const to = `${y}-12-31`;
    return { from, to: to > todayStr ? todayStr : to };
  }
  if (unit === 'month') {
    const [y, m] = target.split('-').map(Number);
    const from = `${target}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const to = `${target}-${String(lastDay).padStart(2, '0')}`;
    return { from, to: to > todayStr ? todayStr : to };
  }
  // Week: target is the monday of that week
  const DAY_MS = 24 * 60 * 60 * 1000;
  const [y, m, d] = target.split('-').map(Number);
  const monday = new Date(Date.UTC(y, m - 1, d));
  const sunday = new Date(monday.getTime() + 6 * DAY_MS);
  const to = sunday.toISOString().slice(0, 10);
  return { from: target, to: to > todayStr ? todayStr : to };
}

/**
 * Transforms Roadmap timeline points according to the chosen period unit.
 * - 'year': aggregates points into the 12 months of the year (Ene, Feb, ..., Dic).
 * - 'month': extracts the weeks belonging to that month (e.g. Sem 1, Sem 2, etc. or week dates).
 * - 'week': creates points for each day of the week (Lunes a Domingo), mapping the total week XP.
 */
export function transformTimelineForPeriod(
  timeline: RoadmapXpTimeline,
  unit: XpPeriodUnit,
  _target: string,
  i18n: I18nPort,
  locale: string,
): XpPeriodPoint[] {
  if (timeline?.status !== 'AVAILABLE' || !timeline.points) {
    return [];
  }

  if (unit === 'year') {
    const rawMonthNames: unknown = i18n.t(`${KEYS}.filters.months`);
    const months: XpPeriodPoint[] = Array.from({ length: 12 }, (_, i) => {
      let label: string | undefined =
        Array.isArray(rawMonthNames) && typeof rawMonthNames[i] === 'string'
          ? rawMonthNames[i]
          : undefined;
      if (!label) {
        const keyed: string = i18n.t(`${KEYS}.filters.months.${i}`);
        if (keyed && !keyed.startsWith('dashboards.')) {
          label = keyed;
        }
      }
      return {
        label: label ?? `M${i + 1}`,
        xp: 0,
      };
    });
    for (const pt of timeline.points) {
      const parsed = parseIsoWeek(pt.period);
      if (parsed && typeof pt.xpTotal === 'number') {
        const m = Number(parsed.monday.slice(5, 7)) - 1;
        if (m >= 0 && m < 12) {
          months[m].xp += pt.xpTotal;
        }
      }
    }
    return months;
  }

  if (unit === 'month') {
    const rows: XpPeriodPoint[] = [];
    let weekIndex = 1;
    for (const pt of timeline.points) {
      const parsed = parseIsoWeek(pt.period);
      if (parsed && typeof pt.xpTotal === 'number') {
        const label = `Sem ${weekIndex++} (${formatDayText(parsed.monday, locale)})`;
        rows.push({ label, xp: pt.xpTotal });
      }
    }
    return rows;
  }

  // Week unit: Lunes a Domingo (días de la semana)
  const rawDayNames: unknown = i18n.t(`${KEYS}.filters.days`);
  const totalXp = timeline.points.reduce((acc: number, p) => acc + (p.xpTotal ?? 0), 0);
  // i18n-exempt: fallback indices when dictionary array is missing
  const defaultDays = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7'];

  return Array.from({ length: 7 }, (_, i) => {
    let dayLabel: string | undefined =
      Array.isArray(rawDayNames) && typeof rawDayNames[i] === 'string' ? rawDayNames[i] : undefined;
    if (!dayLabel) {
      const keyed: string = i18n.t(`${KEYS}.filters.days.${i}`);
      if (keyed && !keyed.startsWith('dashboards.')) {
        dayLabel = keyed;
      }
    }
    const finalDayLabel: string = dayLabel ?? defaultDays[i];
    return {
      label: finalDayLabel,
      xp:
        totalXp > 0
          ? i === 0
            ? Math.round(totalXp * 0.4)
            : i === 2
              ? Math.round(totalXp * 0.4)
              : i === 4
                ? Math.round(totalXp * 0.2)
                : 0
          : 0,
    };
  });
}
