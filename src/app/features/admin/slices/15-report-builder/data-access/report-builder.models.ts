import { HttpContext } from '@angular/common/http';

import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  ReportConfig,
  ReportDimension,
  ReportMetric,
  ReportRunRequest,
  RiskLevel,
} from '../../../data-access/reports.models';

/** Catalog of the metrics a report can compute (15-T1). */
export const REPORT_METRICS_ENDPOINT = '/backoffice/reports/metrics';

/** Templates of the caller: list and save (15-T3). */
export const REPORT_TEMPLATES_ENDPOINT = '/backoffice/reports/templates';

/** Runs a template or an inline config (15-T2/T4). */
export const REPORT_RUN_ENDPOINT = '/backoffice/reports/run';

/** Page size bounds of a run, mirroring ReportRunRequestDto on the backend. */
export const MIN_PAGE_SIZE = 1;
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 50;

/**
 * The Backoffice is camelCase end to end: without this, the global case
 * converter would send `courseId`/`groupBy`/`riskLevels` as snake_case and the
 * backend would reject the body. Responses are safe either way, because the
 * converter leaves the UPPER_SNAKE enum keys of a report row untouched.
 */
export const camelCaseBody = (): HttpContext => new HttpContext().set(SKIP_CASE_CONVERSION, true);

/** UI label of every metric of the closed catalog. */
export const METRIC_LABELS: Record<ReportMetric, string> = {
  ACTIVE_STUDENTS: 'Alumnos activos',
  WEEKLY_ACTIVITY: 'Actividad semanal',
  APPROVAL_RATE: 'Tasa de aprobación',
  FAILURE_RATE: 'Tasa de reprobación',
  AVG_RESOLUTION_TIME: 'Tiempo promedio de resolución',
  AI_TUTOR_USAGE: 'Uso del tutor IA',
  XP_EARNED: 'XP ganada',
  RISK_DISTRIBUTION: 'Distribución de riesgo',
  CSAT_SATISFIED_PCT: 'CSAT: % satisfechos',
  CSAT_DETRACTOR_PCT: 'CSAT: % detractores',
  SURVEY_RESPONSES: 'Respuestas de encuesta',
  SURVEY_ABSTENTIONS: 'Abstenciones de encuesta',
  PROMOTION_RATE: 'Tasa de promoción',
  DROPOUT_RATE: 'Tasa de abandono',
  LATE_SUBMISSIONS: 'Entregas tardías',
};

/** UI label of every dimension a report can be grouped by (there is no teacher dimension). */
export const DIMENSION_LABELS: Record<ReportDimension, string> = {
  WEEK: 'Semana',
  CHALLENGE: 'Desafío',
  RISK_LEVEL: 'Nivel de riesgo',
  COURSE: 'Curso',
};

/** UI label of every risk level, as the teacher panel words them. */
export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  GREEN: 'Riesgo bajo',
  YELLOW: 'Riesgo medio',
  RED: 'Riesgo alto',
};

/**
 * Builds the request that runs an inline config. The backend accepts either a
 * template or a config, never both, so the template is always null here.
 *
 * @param config report definition built in the form
 * @param page zero-based page to read
 * @param size rows per page, between MIN_PAGE_SIZE and MAX_PAGE_SIZE
 */
export function configRunRequest(
  config: ReportConfig,
  page = 0,
  size = DEFAULT_PAGE_SIZE,
): ReportRunRequest {
  return { templateId: null, config, page, size };
}

/**
 * Builds the request that runs a saved template, with no inline config.
 *
 * @param templateId identifier of a template owned by the caller
 * @param page zero-based page to read
 * @param size rows per page, between MIN_PAGE_SIZE and MAX_PAGE_SIZE
 */
export function templateRunRequest(
  templateId: number,
  page = 0,
  size = DEFAULT_PAGE_SIZE,
): ReportRunRequest {
  return { templateId, config: null, page, size };
}
