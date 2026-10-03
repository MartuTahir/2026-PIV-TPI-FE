import { HttpContext } from '@angular/common/http';

import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  ReportConfig,
  ReportDimension,
  ReportMetric,
  ReportRunRequest,
  ReportTemplate,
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

/** What the form asks to save: the current definition under a name. */
export interface TemplateSaveRequest {
  name: string;
  favorite: boolean;
  config: ReportConfig;
}

/** Shown when the user tries to save a template without a name. */
export const TEMPLATE_NAME_REQUIRED_MESSAGE = 'Poné un nombre para la plantilla.';

/**
 * Builds the template the backend saves. Its course is the one of the config,
 * so both always agree; the id stays null until the backend assigns it.
 *
 * @param request name, favorite flag and definition coming from the form
 */
export function newTemplate(request: TemplateSaveRequest): ReportTemplate {
  return {
    id: null,
    name: request.name,
    courseId: request.config.courseId,
    config: request.config,
    favorite: request.favorite,
  };
}

/**
 * Orders the caller's templates for the list: favorites first, then by name.
 *
 * @param templates templates as the backend returned them
 * @returns a new sorted array; the input is not mutated
 */
export function sortTemplates(templates: readonly ReportTemplate[]): ReportTemplate[] {
  return [...templates].sort(
    (left, right) =>
      Number(right.favorite) - Number(left.favorite) || left.name.localeCompare(right.name, 'es'),
  );
}

/**
 * Column and row shapes of GenericTable. The UI kit exports the component but
 * not these types, so they are declared here with the same structure.
 */
export interface ReportTableColumn {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
}

export type ReportTableRow = Record<string, string | number | boolean | null>;

/**
 * Row count in words, singular for one row.
 *
 * @param count number of rows
 */
export function rowsLabel(count: number): string {
  return count === 1 ? '1 fila' : `${count} filas`;
}
