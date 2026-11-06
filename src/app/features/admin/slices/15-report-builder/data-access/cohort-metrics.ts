import { ReportDimension, ReportMetric } from '../../../data-access/reports.models';

/**
 * Rules of the metrics that come from a closed cohort in the report builder: the survey metrics
 * and the promotion and dropout rates. They mirror what the backend enforces (MetricRules and
 * ReportDefinitionValidator): both are computed once per course, from the survey the cohort
 * closed or from the final academic statuses it had when it was archived, so they can only be
 * grouped by course, and never filtered by risk level, so the figures are not crossed with
 * subgroups of students.
 *
 * All functions here are pure, so they are unit-tested without a TestBed in
 * `cohort-metrics.spec.ts`.
 */

/** Metrics computed from the closed survey summary of each course. */
export const SURVEY_METRICS: readonly ReportMetric[] = [
  'CSAT_SATISFIED_PCT',
  'CSAT_DETRACTOR_PCT',
  'SURVEY_RESPONSES',
  'SURVEY_ABSTENTIONS',
];

/** Metrics computed from the final academic statuses of each archived cohort. */
export const OUTCOME_METRICS: readonly ReportMetric[] = ['PROMOTION_RATE', 'DROPOUT_RATE'];

/** The only dimension a report with cohort metrics may be grouped by. */
export const COHORT_GROUP_BY: ReportDimension = 'COURSE';

/**
 * Tells whether any of the metrics comes from the surveys.
 *
 * @param metrics metrics of a report definition or of a run
 */
export function hasSurveyMetric(metrics: readonly ReportMetric[]): boolean {
  return metrics.some(metric => SURVEY_METRICS.includes(metric));
}

/**
 * Tells whether any of the metrics is the promotion or the dropout rate.
 *
 * @param metrics metrics of a report definition or of a run
 */
export function hasOutcomeMetric(metrics: readonly ReportMetric[]): boolean {
  return metrics.some(metric => OUTCOME_METRICS.includes(metric));
}

/**
 * Tells whether any of the metrics is computed per closed cohort, which is what restricts the
 * grouping and the risk filter.
 *
 * @param metrics metrics of a report definition or of a run
 */
export function hasCohortMetric(metrics: readonly ReportMetric[]): boolean {
  return hasSurveyMetric(metrics) || hasOutcomeMetric(metrics);
}
