import { DEFAULT_SYSTEM_SETTINGS, ReportLimits } from '../../../../../core/config/system-settings';

import { ReportConfig } from '../../../data-access/reports.models';
import {
  MAX_PERIOD_DAYS,
  MIN_PERIOD_DAYS,
  periodDays,
  todayIsoDate,
} from '../../../utils/date-range.util';

/** Reasons a report definition cannot be run, checked before calling the backend. */
export type ReportConfigError =
  | 'NO_METRICS'
  | 'RISK_LEVEL_REQUIRED'
  | 'PERIOD_MISSING'
  | 'PERIOD_REVERSED'
  | 'PERIOD_FUTURE'
  | 'PERIOD_TOO_SHORT'
  | 'PERIOD_TOO_LONG';

/** Message shown to the user for each validation error. */
export const REPORT_CONFIG_ERROR_MESSAGES: Record<ReportConfigError, string> = {
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  NO_METRICS: 'Elegí al menos una métrica.',
  RISK_LEVEL_REQUIRED:
    // i18n-exempt: Spanish fallback; the dictionaries hold the translation
    'La métrica «Distribución de riesgo» necesita agrupar por «Nivel de riesgo».',
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  PERIOD_MISSING: 'Completá la fecha de inicio y la de fin del período.',
  PERIOD_REVERSED: 'La fecha de fin no puede ser anterior a la de inicio.',
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  PERIOD_FUTURE: 'El período no puede incluir fechas futuras.',
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  PERIOD_TOO_SHORT: `El período debe cubrir al menos ${MIN_PERIOD_DAYS} días, contando el de inicio y el de fin.`,
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  PERIOD_TOO_LONG: `El período no puede superar los ${MAX_PERIOD_DAYS} días, contando el de inicio y el de fin.`,
};

/** i18n keys for each validation error. */
export const REPORT_CONFIG_ERROR_KEYS: Record<ReportConfigError, string> = {
  NO_METRICS: 'admin.reportBuilder.validation.noMetrics',
  RISK_LEVEL_REQUIRED: 'admin.reportBuilder.validation.riskLevelRequired',
  PERIOD_MISSING: 'admin.reportBuilder.validation.periodMissing',
  PERIOD_REVERSED: 'admin.reportBuilder.validation.periodReversed',
  PERIOD_FUTURE: 'admin.reportBuilder.validation.periodFuture',
  PERIOD_TOO_SHORT: 'admin.reportBuilder.validation.periodTooShort',
  PERIOD_TOO_LONG: 'admin.reportBuilder.validation.periodTooLong',
};

/**
 * Validates a report definition with the rules the backend enforces: at least
 * one metric, a period that does not end before it starts, and the inclusive
 * minimum and maximum lengths configured through SYS-05. The engine answers
 * 422 when the configured period bounds are exceeded.
 * RISK_DISTRIBUTION only makes sense split by risk level, so it requires that
 * dimension; the rest of the metric x dimension matrix is not checked here.
 *
 * @param config report definition built in the form
 * @param today current date, `yyyy-MM-dd`; defaults to the browser's local today
 * @param limits active SYS-05 limits, or the seed while settings are unavailable
 * @returns every rule the config breaks; empty when it can be run
 */
export function validateReportConfig(
  config: ReportConfig,
  today: string = todayIsoDate(),
  limits: ReportLimits = DEFAULT_SYSTEM_SETTINGS.reportLimits,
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
    } else {
      const days = periodDays(config.from, config.to);
      if (days < limits.minDays) {
        errors.push('PERIOD_TOO_SHORT');
      } else if (days > limits.maxDays) {
        errors.push('PERIOD_TOO_LONG');
      }
    }
    if (config.from > today || config.to > today) {
      errors.push('PERIOD_FUTURE');
    }
  }
  return errors;
}
