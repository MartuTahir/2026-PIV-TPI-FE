import { ReportConfig } from '../../../data-access/reports.models';

/** Reasons a report definition cannot be run, checked before calling the backend. */
export type ReportConfigError = 'NO_METRICS' | 'PERIOD_MISSING' | 'PERIOD_REVERSED';

/** Message shown to the user for each validation error. */
export const REPORT_CONFIG_ERROR_MESSAGES: Record<ReportConfigError, string> = {
  NO_METRICS: 'Elegí al menos una métrica.',
  PERIOD_MISSING: 'Completá la fecha de inicio y la de fin del período.',
  PERIOD_REVERSED: 'La fecha de fin no puede ser anterior a la de inicio.',
};

/**
 * Validates a report definition with the same rules the backend enforces
 * (ReportConfigDto: at least one metric, a period that does not end before it
 * starts). The maximum period length is still to be agreed with the engine
 * owner, so it is left to the backend, which answers 400 when exceeded.
 *
 * @param config report definition built in the form
 * @returns every rule the config breaks; empty when it can be run
 */
export function validateReportConfig(config: ReportConfig): ReportConfigError[] {
  const errors: ReportConfigError[] = [];
  if (config.metrics.length === 0) {
    errors.push('NO_METRICS');
  }
  if (!config.from || !config.to) {
    errors.push('PERIOD_MISSING');
  } else if (config.to < config.from) {
    // ISO dates (YYYY-MM-DD) order lexicographically like the calendar.
    errors.push('PERIOD_REVERSED');
  }
  return errors;
}
