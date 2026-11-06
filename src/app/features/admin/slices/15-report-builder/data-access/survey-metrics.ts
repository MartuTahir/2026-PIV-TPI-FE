import { ReportDimension, ReportMetric } from '../../../data-access/reports.models';

/**
 * Rules of the survey metrics in the report builder. They mirror what the backend enforces
 * (MetricRules and ReportDefinitionValidator): a survey is closed once per course, so its
 * metrics can only be grouped by course, and never filtered by risk level, so the answers are
 * not crossed with subgroups of students.
 *
 * All functions here are pure, so they are unit-tested without a TestBed in
 * `survey-metrics.spec.ts`.
 */

/** Metrics computed from the closed survey summary of each course. */
export const SURVEY_METRICS: readonly ReportMetric[] = [
  'CSAT_SATISFIED_PCT',
  'CSAT_DETRACTOR_PCT',
  'SURVEY_RESPONSES',
  'SURVEY_ABSTENTIONS',
];

/** The only dimension a report with survey metrics may be grouped by. */
export const SURVEY_GROUP_BY: ReportDimension = 'COURSE';

/**
 * Tells whether any of the metrics comes from the surveys.
 *
 * @param metrics metrics of a report definition or of a run
 */
export function hasSurveyMetric(metrics: readonly ReportMetric[]): boolean {
  return metrics.some(metric => SURVEY_METRICS.includes(metric));
}
