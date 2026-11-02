import { I18nPort } from '../../../../../core/i18n';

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

/** What the results screen says about the survey metrics of a run. */
export interface SurveyNotice {
  title: string;
  /** Sentences already assembled, one per paragraph. */
  paragraphs: string[];
}

/**
 * Explains why a survey cell can be empty and what the survey metrics leave out: the course
 * must have a closed survey and enough people (PAR-18), the period does not apply, and an
 * ungrouped total only adds up the courses that show their values.
 *
 * @param metrics metrics of the run
 * @param groupBy dimensions the run was grouped by
 * @param i18n translations
 * @returns the notice, or null when the run has no survey metric
 */
export function buildSurveyNotice(
  metrics: readonly ReportMetric[],
  groupBy: readonly ReportDimension[],
  i18n: I18nPort,
): SurveyNotice | null {
  if (!hasSurveyMetric(metrics)) {
    return null;
  }
  const key = 'admin.reportBuilder.results.survey';
  const paragraphs = [i18n.t(`${key}.visibility`), i18n.t(`${key}.period`)];
  if (groupBy.length === 0) {
    paragraphs.push(i18n.t(`${key}.total`));
  }
  return { title: i18n.t(`${key}.title`), paragraphs };
}
