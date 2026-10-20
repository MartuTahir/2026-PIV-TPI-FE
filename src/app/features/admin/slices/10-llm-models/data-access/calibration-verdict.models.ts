/**
 * Calibration verdict of the active evaluator model (#284, HU07).
 *
 * llm-service (T07) runs the calibration against the Golden Set and decides the verdict; the
 * Backoffice only governs the tolerance (PAR-14) and shows the result. The shapes below follow
 * `CalibrationRun` of the T07 contract (Skill Hub `backoffice-admin-and-llm-service-integration-contract`
 * v2). The Backoffice facade that will expose them (07-T2) does not exist yet, so nothing calls
 * the backend: the screen gets these values from the page once that endpoint lands.
 */

/** State of a calibration run in llm-service (`CalibrationRun.state` of the T07 OpenAPI). */
export type CalibrationRunState = 'QUEUED' | 'RUNNING' | 'PASSED' | 'FAILED' | 'CANCELLED';

/** PAR-14: the largest mean error and the largest error of a single case, in 0-100 points. */
export interface CalibrationTolerance {
  average: number;
  dimension: number;
}

/** Last calibration run of the active evaluator model, as T07 reports it. */
export interface CalibrationRunSummary {
  runId: string;
  state: CalibrationRunState;
  /** Mean absolute error against the Golden Set; null or absent until the run ends (optional in T07). */
  maeFinal?: number | null;
  /** Largest error of a single Golden Set case; null or absent until the run ends (optional in T07). */
  maxIndividualError?: number | null;
  /** ISO instant the run ended; null while it runs. */
  finishedAt: string | null;
}

/** What the screen says about the active evaluator. */
export type CalibrationVerdict =
  'WITHIN_TOLERANCE' | 'OUT_OF_TOLERANCE' | 'IN_PROGRESS' | 'NOT_CALIBRATED';

/** Badge tones the verdict uses; it never relies on the color alone. */
export type CalibrationVerdictTone = 'success' | 'danger' | 'primary' | 'neutral';

/** One error measured by the run against its PAR-14 limit. */
export interface CalibrationMeasureView {
  label: string;
  /** e.g. "6,2 puntos" */
  value: string;
  /** e.g. "máximo 5 puntos" */
  limit: string;
  exceeded: boolean;
}

/** The verdict ready to print. */
export interface CalibrationVerdictView {
  verdict: CalibrationVerdict;
  label: string;
  tone: CalibrationVerdictTone;
  /** One sentence on what the verdict means for the admin. */
  summary: string;
  /** Errors of a finished run against PAR-14; empty while there is none. */
  measures: CalibrationMeasureView[];
}

/** Text of every verdict. */
export const CALIBRATION_VERDICT_LABELS: Readonly<Record<CalibrationVerdict, string>> = {
  WITHIN_TOLERANCE: 'Dentro de tolerancia',
  OUT_OF_TOLERANCE: 'Fuera de tolerancia',
  IN_PROGRESS: 'Calibrando',
  NOT_CALIBRATED: 'Sin calibrar',
};

const VERDICT_TONES: Readonly<Record<CalibrationVerdict, CalibrationVerdictTone>> = {
  WITHIN_TOLERANCE: 'success',
  OUT_OF_TOLERANCE: 'danger',
  IN_PROGRESS: 'primary',
  NOT_CALIBRATED: 'neutral',
};

const VERDICT_SUMMARIES: Readonly<Record<CalibrationVerdict, string>> = {
  WITHIN_TOLERANCE: 'La última calibración del evaluador activo cumple PAR-14.',
  OUT_OF_TOLERANCE:
    'La última calibración del evaluador activo no cumple PAR-14. El modelo sigue activo hasta que lo cambies.',
  IN_PROGRESS: 'Hay una calibración en curso; el veredicto aparece cuando termine.',
  NOT_CALIBRATED: 'El evaluador activo todavía no tiene una calibración terminada.',
};

const POINTS = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

/** "6,2 puntos" */
export function pointsText(value: number): string {
  return `${POINTS.format(value)} puntos`;
}

/**
 * Verdict of the last run. The pass or fail comes from llm-service (it owns the verdict); the
 * Backoffice does not recompute it from PAR-14.
 *
 * @param run last run of the active evaluator, or null when it never ran
 */
export function verdictOf(run: CalibrationRunSummary | null): CalibrationVerdict {
  if (!run) {
    return 'NOT_CALIBRATED';
  }
  switch (run.state) {
    case 'PASSED':
      return 'WITHIN_TOLERANCE';
    case 'FAILED':
      return 'OUT_OF_TOLERANCE';
    case 'QUEUED':
    case 'RUNNING':
      return 'IN_PROGRESS';
    // A cancelled run never reached a verdict, and a state llm-service adds later must not
    // read as a calibration in progress.
    case 'CANCELLED':
    default:
      return 'NOT_CALIBRATED';
  }
}

/**
 * Errors of a finished run next to their PAR-14 limits. `exceeded` only points the admin to the
 * limit that was crossed; a measure missing from the run is left out.
 */
export function measuresOf(
  run: CalibrationRunSummary | null,
  tolerance: CalibrationTolerance,
): CalibrationMeasureView[] {
  if (!run || (run.state !== 'PASSED' && run.state !== 'FAILED')) {
    return [];
  }
  const measures: CalibrationMeasureView[] = [];
  // `!= null` also leaves out a measure absent from the JSON, which would print "NaN puntos".
  if (run.maeFinal != null) {
    measures.push({
      label: 'Error promedio',
      value: pointsText(run.maeFinal),
      limit: `máximo ${pointsText(tolerance.average)}`,
      exceeded: run.maeFinal > tolerance.average,
    });
  }
  if (run.maxIndividualError != null) {
    measures.push({
      label: 'Peor caso',
      value: pointsText(run.maxIndividualError),
      limit: `máximo ${pointsText(tolerance.dimension)}`,
      exceeded: run.maxIndividualError > tolerance.dimension,
    });
  }
  return measures;
}

/**
 * Everything the indicator prints for the last run of the active evaluator.
 *
 * @param run last run, or null when the evaluator was never calibrated
 * @param tolerance PAR-14 in force
 */
export function toVerdictView(
  run: CalibrationRunSummary | null,
  tolerance: CalibrationTolerance,
): CalibrationVerdictView {
  const verdict = verdictOf(run);
  return {
    verdict,
    label: CALIBRATION_VERDICT_LABELS[verdict],
    tone: VERDICT_TONES[verdict],
    summary: VERDICT_SUMMARIES[verdict],
    measures: measuresOf(run, tolerance),
  };
}
