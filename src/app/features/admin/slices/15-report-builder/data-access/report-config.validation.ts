import { ReportConfig } from '../../../data-access/reports.models';
import { todayIsoDate } from '../../../utils/date-range.util';

/** Reasons a report definition cannot be run, checked before calling the backend. */
export type ReportConfigError =
  | 'NO_METRICS'
  | 'RISK_LEVEL_REQUIRED'
  | 'PERIOD_MISSING'
  | 'PERIOD_REVERSED'
  | 'PERIOD_FUTURE'
  | 'PERIOD_TOO_LONG';

/** Longest period a report may cover, in calendar days with both ends included. */
export const MAX_PERIOD_DAYS = 180;

/** Message shown to the user for each validation error. */
export const REPORT_CONFIG_ERROR_MESSAGES: Record<ReportConfigError, string> = {
  NO_METRICS: 'Elegí al menos una métrica.',
  RISK_LEVEL_REQUIRED:
    'La métrica «Distribución de riesgo» necesita agrupar por «Nivel de riesgo».',
  PERIOD_MISSING: 'Completá la fecha de inicio y la de fin del período.',
  PERIOD_REVERSED: 'La fecha de fin no puede ser anterior a la de inicio.',
  PERIOD_FUTURE: 'El período no puede incluir fechas futuras.',
  PERIOD_TOO_LONG: `El período no puede superar los ${MAX_PERIOD_DAYS} días, contando el de inicio y el de fin.`,
};

/**
 * Validates a report definition with the rules the backend enforces: at least
 * one metric, a period that does not end before it starts (400 otherwise) and
 * that covers at most MAX_PERIOD_DAYS days, both ends included (the engine
 * answers 422 when exceeded). RISK_DISTRIBUTION only makes sense split by risk
 * level, so it requires that dimension; the rest of the metric x dimension
 * matrix is not checked here.
 *
 * @param config report definition built in the form
 * @param today current date, `yyyy-MM-dd`; defaults to the browser's local today
 * @returns every rule the config breaks; empty when it can be run
 */
export function validateReportConfig(
  config: ReportConfig,
  today: string = todayIsoDate(),
): ReportConfigError[] {
  const errors: ReportConfigError[] = [];
  if (config.metrics.length === 0) {
    errors.push('NO_METRICS');
  }
  if (config.metrics.includes('RISK_DISTRIBUTION') && !config.groupBy.includes('RISK_LEVEL')) {
    errors.push('RISK_LEVEL_REQUIRED');
  }
  if (!config.from || !config.to) {
    errors.push('PERIOD_MISSING');
  } else {
    if (config.to < config.from) {
      // ISO dates (YYYY-MM-DD) order lexicographically like the calendar.
      errors.push('PERIOD_REVERSED');
    } else if (periodDays(config.from, config.to) > MAX_PERIOD_DAYS) {
      errors.push('PERIOD_TOO_LONG');
    }
    if (config.from > today || config.to > today) {
      errors.push('PERIOD_FUTURE');
    }
  }
  return errors;
}

const MILLISECONDS_PER_DAY = 86_400_000;

/**
 * Calendar days of a period, both ends included (a single day is 1). Each date
 * is read as UTC midnight, where every day lasts exactly 24 hours, so the count
 * does not depend on the browser's time zone nor on daylight saving changes.
 *
 * @param from first day, `yyyy-MM-dd`
 * @param to last day, `yyyy-MM-dd`
 * @returns the number of days, or NaN when a date is not `yyyy-MM-dd`
 */
function periodDays(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / MILLISECONDS_PER_DAY) + 1;
}

/** UTC midnight of a `yyyy-MM-dd` date, in milliseconds; NaN when it is malformed. */
function utcDay(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}
