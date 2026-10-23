/**
 * Why the values of a KPI are shown or hidden. `NO_DATA` means no survey summary reached the
 * Backoffice yet: there is nothing to show, not even a count of zero answers.
 */
export type CsatKpiStatus =
  'AVAILABLE' | 'INSUFFICIENT_SAMPLE' | 'AVAILABLE_AFTER_COURSE_CLOSE' | 'NO_DATA';

/** Every status this front end knows; the backend sends it as free text, so it is checked at runtime. */
const CSAT_KPI_STATUSES: readonly CsatKpiStatus[] = [
  'AVAILABLE',
  'INSUFFICIENT_SAMPLE',
  'AVAILABLE_AFTER_COURSE_CLOSE',
  'NO_DATA',
];

/**
 * CSAT KPIs of a course or the whole platform (HU13), built from aggregated
 * survey counts only: they never carry who answered or when.
 */
export interface CsatKpi {
  /** Course the KPIs belong to, or null for the whole platform (ADMIN). */
  courseId: string | null;

  /** Why the values are shown or hidden; absent while the backend does not send it yet. */
  status?: CsatKpiStatus;

  /** Answers per star, keyed by "1" to "5"; empty while the KPI is hidden (insufficient sample, before the course closes) or has no data. */
  distribution: Partial<Record<string, number>>;

  /** Answers received, not counting abstentions. */
  responses: number;

  /** Explicit abstentions, reported apart; null while hidden (RF-ENC-10). */
  abstentions: number | null;

  /** Share of 4-5 star answers, or null when it is not shown. */
  satisfiedPct: number | null;

  /** Share of 1-2 star answers, or null when it is not shown. */
  detractorPct: number | null;

  /** True when answers are below the PAR-18 threshold. */
  insufficientSample: boolean;

  /** True when scores are only visible after the course closes. */
  availableAfterCourseClose: boolean;
}

/**
 * Status of a KPI. The backend's own when it sends one this front end knows; otherwise (no status,
 * or one it does not know) it is read from the flags and the values, so a backend that predates the
 * field or adds a new status is still told apart: a KPI without values, without a flag and without
 * answers has no data, which is not the same as a sample of zero answers.
 *
 * @param kpi the KPI to read the status of.
 * @returns why its values are shown or hidden.
 */
export function csatKpiStatus(kpi: CsatKpi): CsatKpiStatus {
  if (kpi.status && CSAT_KPI_STATUSES.includes(kpi.status)) {
    return kpi.status;
  }
  if (kpi.insufficientSample) {
    return 'INSUFFICIENT_SAMPLE';
  }
  if (kpi.availableAfterCourseClose) {
    return 'AVAILABLE_AFTER_COURSE_CLOSE';
  }
  const hasNoValues = kpi.satisfiedPct === null && kpi.detractorPct === null;
  return hasNoValues && kpi.responses === 0 ? 'NO_DATA' : 'AVAILABLE';
}
