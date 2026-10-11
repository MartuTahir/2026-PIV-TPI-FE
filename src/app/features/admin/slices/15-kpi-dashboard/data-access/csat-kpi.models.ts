/**
 * CSAT KPIs of a course or the whole platform (HU13), built from aggregated
 * survey counts only: they never carry who answered or when.
 */
export interface CsatKpi {
  /** Course the KPIs belong to, or null for the whole platform (ADMIN). */
  courseId: string | null;

  /** Answers per star, keyed by "1" to "5"; empty while the KPI is hidden (insufficient sample or before the course closes). */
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
