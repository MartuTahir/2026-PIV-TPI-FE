import { formatNumber } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../core/models/problem-details.model';

/**
 * Wire types of the teacher calibration endpoints of llm-service (`/api/llm/courses/{id}/...`).
 * They keep the backend's casing because the case converter would rewrite dimension keys
 * (`AUTONOMY`) and the case input's `challengeContext`; every request skips it.
 */

/** The five institutional dimensions of a course rubric, in display order. */
export const DIMENSIONS = [
  'AUTONOMY',
  'CLARITY',
  'PROGRESSION',
  'COMPLIANCE',
  'EFFICIENCY',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

/** @param value a value from the wire (e.g. a 400's `field`) @returns whether it names a dimension */
export function isDimension(value: unknown): value is Dimension {
  return typeof value === 'string' && (DIMENSIONS as readonly string[]).includes(value);
}

/** PAR-14: a run passes with a final MAE up to 5 and no individual error above 10. */
export const MAX_FINAL_MAE = 5;
export const MAX_INDIVIDUAL_ERROR = 10;

/** A Golden Set is published with 3 to 5 cases. */
export const MIN_CASES = 3;
export const MAX_CASES = 5;

export type VersionState = 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED';

export interface RubricAnchor {
  behavior: string | null;
  reference_score: number | null;
  example: string | null;
}

export interface RubricAnchors {
  low: RubricAnchor | null;
  medium: RubricAnchor | null;
  high: RubricAnchor | null;
}

export interface RubricDimension {
  key: Dimension;
  label: string | null;
  criterion: string | null;
  anchors: RubricAnchors | null;
  weight: number | null;
}

/** `GET /rubrics`, `GET /rubrics/{id}`, `GET /rubric-templates`. */
export interface RubricVersion {
  id: string;
  family_id: string;
  version: number;
  name: string;
  state: VersionState;
  revision: number;
  template_origin_version_id?: string | null;
  dimensions?: RubricDimension[] | null;
}

export interface Page<T> {
  items: T[];
}

/** One case as the version list shows it. */
export interface GoldenSetCaseSummary {
  id: string;
  order: number;
  author?: string | null;
  review_state?: string | null;
}

/** `GET /golden-sets` items. */
export interface GoldenSetVersion {
  id: string;
  family_id: string;
  name: string;
  version: number;
  state: VersionState;
  based_on_version_id?: string | null;
  cases?: GoldenSetCaseSummary[] | null;
  created_at?: string | null;
}

/** `GET /golden-sets/base-versions` items: a published platform version a course can copy. */
export interface BaseGoldenSetVersion {
  id: string;
  family_id: string;
  name: string;
  version: number;
  case_count: number;
}

export type TranscriptRole = 'STUDENT' | 'TUTOR';

export interface TranscriptMessage {
  role: TranscriptRole;
  content: string;
  position: number;
}

export interface ChallengeContext {
  externalChallengeId?: string;
  statement?: string;
}

export type DimensionScores = Partial<Record<Dimension, number>>;
export type DimensionNotes = Partial<Record<Dimension, string>>;

/** A case of a version detail; the editable fields round-trip into a PATCH. */
export interface GoldenSetCase {
  id: string;
  order: number;
  transcript: TranscriptMessage[];
  reference_scores: DimensionScores;
  challengeContext?: ChallengeContext | null;
  metadata?: Record<string, unknown> | null;
  author?: string | null;
  review_state?: string | null;
  score_justifications?: DimensionNotes | null;
}

/** `GET /golden-sets/{id}`. */
export interface GoldenSetDetail {
  id: string;
  family_id: string;
  name: string;
  version: number;
  state: VersionState;
  based_on_version_id?: string | null;
  cases: GoldenSetCase[];
}

/** Body of `POST /golden-sets/{id}/cases` and `PATCH .../cases/{caseId}` (full replace). */
export interface GoldenSetCaseInput {
  transcript: TranscriptMessage[];
  challengeContext?: ChallengeContext | null;
  metadata?: Record<string, unknown> | null;
  reference_scores: DimensionScores;
  score_justifications?: DimensionNotes | null;
}

export type RunState = 'QUEUED' | 'RUNNING' | 'PASSED' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

/** `GET /calibrations` items and the run of every write. Null fields are left out. */
export interface CalibrationRun {
  id: string;
  course_id: string;
  stage?: string;
  state: RunState;
  progress?: number;
  rubric_version_id?: string;
  golden_set_version_id?: string;
  model_deployment_id?: string;
  mae_final?: number;
  max_individual_error?: number;
  created_at?: string;
  finished_at?: string;
  failure_code?: string;
  failure_detail?: string;
  expiration_reason?: string;
}

export type StabilityState = 'RUNNING' | 'STABLE_PASSED' | 'FAILED';

/** `GET /calibrations/stability-groups` items: one start creates a group of 3 runs. */
export interface StabilityGroup {
  id: string;
  state: StabilityState;
  mae_spread?: number;
  created_at?: string;
  finished_at?: string;
  runs: CalibrationRun[];
}

/** `GET /calibrations/{runId}/metrics`: one row per case (and subcriterion). */
export interface RunMetric {
  run_id: string;
  case_id: string;
  subcriterion_id?: string | null;
  dimension?: string | null;
  human_score: number;
  model_score: number;
  absolute_error: number;
  threshold: number;
}

export interface RunMetrics {
  run_id: string;
  metrics: RunMetric[];
}

/** `POST /calibrations/{runId}/activate-preview`. The token is never shown. */
export interface ActivationPreview {
  preview_token: string;
  migrable_challenge_ids: string[];
  locked_challenge_ids: string[];
}

/** `GET /active-calibration` (404 when the course has none). */
export interface ActiveCalibration {
  course_id: string;
  calibration_run_id: string;
  activated_at: string;
}

export type GoverningSource = 'CHALLENGE' | 'COURSE' | 'NONE';

/** `GET /challenge-calibrations/{challengeId}/governing`. */
export interface GoverningCalibration {
  source: GoverningSource;
  calibration_run_id?: string;
}

/** A challenge's own calibration draft. This resource answers in camelCase. */
export interface ChallengeOverlay {
  id: string;
  courseId: string;
  challengeId: string;
  baselineId: string;
  state: string;
  revision: number;
  goldenSetMode?: 'INHERITED' | 'REPLACED' | 'DERIVED';
  goldenSetVersionId?: string | null;
}

/** Stable `code` values the screens decide on (OpenAPI 3.21.0), never the `detail` text. */
const CALIBRATION_ERROR_CODES = [
  'CALIBRATION_VERSIONS_NOT_PUBLISHED',
  'CALIBRATION_MODEL_NOT_SELECTED',
  'CALIBRATION_PREVIEW_INVALID',
  'CALIBRATION_RUN_NOT_PASSED',
  'CALIBRATION_RECALIBRATION_REQUIRED',
  'CALIBRATION_ACTIVATION_CONFLICT',
  'CALIBRATION_PRECONDITION_REQUIRED',
  'CALIBRATION_CHALLENGE_DRAFT_REQUIRED',
  'CALIBRATION_REBASE_REQUIRED',
  'CALIBRATION_CHALLENGE_LOCKED',
  'CALIBRATION_OVERLAY_CHANGE_UNSUPPORTED',
  'CALIBRATION_GOLDEN_SET_INCOMPLETE',
] as const;
export type CalibrationErrorCode = (typeof CALIBRATION_ERROR_CODES)[number];

/**
 * @param failure an HTTP failure of these endpoints
 * @returns its stable calibration code, or null when the backend sent none
 */
export function calibrationErrorCode(failure: unknown): CalibrationErrorCode | null {
  const code = failureAnswer(failure)?.body?.['code'];
  return typeof code === 'string' && (CALIBRATION_ERROR_CODES as readonly string[]).includes(code)
    ? (code as CalibrationErrorCode)
    : null;
}

/**
 * What the server answered to a failed request. The auth interceptor turns every problem+json
 * answer into an `ApiError`; anything else still arrives as the raw `HttpErrorResponse`, and a
 * resource keeps it as the `cause` of its error.
 *
 * @param failure a failed request, or a resource error
 * @returns its status and body, or null when it is not an HTTP failure
 */
export function failureAnswer(
  failure: unknown,
): { status: number; body: Record<string, unknown> | null } | null {
  if (failure instanceof HttpErrorResponse) {
    const body: unknown = failure.error;
    return {
      status: failure.status,
      body: typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null,
    };
  }
  if (failure instanceof ApiError) {
    const body = failure.problem as unknown as Record<string, unknown>;
    return { status: typeof body['status'] === 'number' ? body['status'] : 0, body };
  }
  const cause = (failure as { cause?: unknown } | null | undefined)?.cause;
  return cause && cause !== failure ? failureAnswer(cause) : null;
}

/**
 * @param failure a resource error or an HTTP failure
 * @returns whether the server said "not found" (for the active calibration: "none yet")
 */
export function isNotFound(failure: unknown): boolean {
  return failureAnswer(failure)?.status === 404;
}

/** Poll every 3 s during the first minute of a run, then every 10 s. */
export const POLL_FAST_MS = 3_000;
export const POLL_SLOW_MS = 10_000;
const POLL_FAST_WINDOW_MS = 60_000;

/**
 * @param elapsedMs time since the screen started following a run
 * @returns the wait before the next check
 */
export const nextPollDelay = (elapsedMs: number): number =>
  elapsedMs < POLL_FAST_WINDOW_MS ? POLL_FAST_MS : POLL_SLOW_MS;

/**
 * @param run a finished run
 * @returns whether its numbers meet PAR-14 (final MAE ≤ 5 and no individual error above 10)
 */
export function meetsPar14(
  run: Pick<CalibrationRun, 'mae_final' | 'max_individual_error'>,
): boolean {
  return maeWithinPar14(run) && errorWithinPar14(run);
}

/** @param run a finished run @returns whether its final MAE is at most 5 */
export function maeWithinPar14(run: Pick<CalibrationRun, 'mae_final'>): boolean {
  return run.mae_final !== undefined && run.mae_final <= MAX_FINAL_MAE;
}

/** @param run a finished run @returns whether no case went past the individual error of 10 */
export function errorWithinPar14(run: Pick<CalibrationRun, 'max_individual_error'>): boolean {
  return run.max_individual_error !== undefined && run.max_individual_error <= MAX_INDIVIDUAL_ERROR;
}

/**
 * @param value a PAR-14 number (MAE, error, spread)
 * @param locale the active language
 * @returns it with up to two decimals, or a dash when there is none yet
 */
export function formatScore(value: number | undefined, locale: string): string {
  return value === undefined ? '—' : formatNumber(value, locale, '1.0-2');
}

/** @returns whether no more state changes are expected for the run */
export function isFinalRun(state: RunState): boolean {
  return state === 'PASSED' || state === 'FAILED' || state === 'CANCELLED' || state === 'EXPIRED';
}

/**
 * Weight check of a course rubric: five weights, each above 0, adding up to exactly 100.
 * The missing or extra amount is reported so the teacher redistributes it; never autocompleted.
 *
 * @param dimensions the rubric being edited
 * @returns the total, how far from 100 it is, and whether it can be published
 */
export function weightBalance(dimensions: readonly Pick<RubricDimension, 'weight'>[]): {
  total: number;
  missing: number;
  valid: boolean;
} {
  const weights = dimensions.map(dimension => dimension.weight ?? 0);
  const total = Math.round(weights.reduce((sum, weight) => sum + weight, 0) * 100) / 100;
  return {
    total,
    missing: Math.round((100 - total) * 100) / 100,
    valid:
      weights.length === DIMENSIONS.length && weights.every(weight => weight > 0) && total === 100,
  };
}

/**
 * Anchors of a dimension are complete when the three levels have a behavior and reference scores
 * that strictly increase from low to high (the backend rejects anything else on publish).
 *
 * @param anchors the dimension's anchors
 * @returns whether they are complete and increasing
 */
export function anchorsComplete(anchors: RubricAnchors | null | undefined): boolean {
  const levels = [anchors?.low, anchors?.medium, anchors?.high];
  if (
    levels.some(
      level =>
        !level?.behavior?.trim() ||
        level.reference_score === null ||
        level.reference_score === undefined,
    )
  ) {
    return false;
  }
  const scores = levels.map(level => level!.reference_score!);
  return scores[0] < scores[1] && scores[1] < scores[2];
}

/**
 * @param scores a case's human reference scores
 * @returns whether every dimension has an integer score from 0 to 100
 */
export function scoresComplete(scores: DimensionScores | null | undefined): boolean {
  return DIMENSIONS.every(key => {
    const value = scores?.[key];
    return Number.isInteger(value) && value! >= 0 && value! <= 100;
  });
}
