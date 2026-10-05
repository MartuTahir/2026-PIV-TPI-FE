/**
 * Verdict decided by the Backoffice facade for a calibration run. `DISAPPROVE`
 * follows the institution's contract vocabulary (T03 `result.status`).
 */
export type CalibrationVerdict = 'APPROVED' | 'DISAPPROVE' | 'PENDING';

/**
 * Per-case outcome of a calibration run: the reference score of the golden
 * set case, the score the model produced and the absolute error between them.
 */
export interface CalibrationRunResult {
  /** Id of the golden set case. */
  goldenSetCaseId: string;

  /** Case input text shown to the reviewer. */
  caseInput: string;

  /** Human reference score of the case, from the golden set. */
  referenceScore: number;

  /** Score the calibrated model produced for the case. */
  modelScore: number;

  /** Absolute error `|modelScore - referenceScore|`. */
  absoluteError: number;
}

/**
 * Calibration run of an LLM model against the golden set. MAE, the largest
 * individual error and the verdict are computed by the Backoffice facade
 * (#3539), never locally.
 */
export interface CalibrationRun {
  /** Run id. */
  id: string;

  /** Id of the calibrated model. */
  modelId: string;

  /** Model display name. */
  modelName: string;

  /** Model version. */
  modelVersion: string;

  /** Final mean absolute error, the average of the per-case errors. */
  maeFinal: number;

  /** Largest per-item absolute error. */
  maxIndividualError: number;

  /** Tolerance used for the verdict, read from PAR-14 (`average`). */
  toleranceUsed: number;

  /** Verdict decided by the facade. */
  verdict: CalibrationVerdict;

  /** Creation instant, ISO-8601. */
  createdAt: string;

  /** Per-case results; present in the detail query. */
  results: CalibrationRunResult[];
}

/**
 * Golden set case the facade scores against. The reference score is the human
 * benchmark; the reviewer enters the model score per case in the run form.
 */
export interface GoldenSetCase {
  /** Case id. */
  id: string;

  /** Case input text. */
  input: string;

  /** Human reference score of the case. */
  referenceScore: number;
}

/**
 * Model score entered for one golden set case in the run form.
 */
export interface CalibrationCaseScore {
  /** Id of the golden set case. */
  goldenSetCaseId: string;

  /** Score the model produced for the case. */
  modelScore: number;
}

/**
 * Request to create a calibration run against the facade (#3539). The facade
 * resolves the model by id (404 when missing) and rejects the run when a
 * score is missing for any active case (422).
 */
export interface CreateCalibrationRunRequest {
  /** Id of the calibrated model. */
  modelId: string;

  /** Model score for each active golden set case. */
  scores: CalibrationCaseScore[];
}
