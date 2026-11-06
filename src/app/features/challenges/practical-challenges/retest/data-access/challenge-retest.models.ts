/**
 * Models of the retest of the submitted attempts of a practical challenge (G05).
 *
 * The wire is snake_case and the case converter interceptor turns it into the camelCase used here, so these
 * interfaces mirror the backend DTOs field by field (`docs/app_doc/challenge-retest.md` in the backend repo).
 */

/** Who owns the grade of an attempt, which decides how a retest grades it again. */
export type RetestGradingKind = 'ENGINE' | 'PLAN' | 'FIRST';

/** What happens to the scores the AI evaluator already gave to an attempt graded by a plan. */
export type RetestLlmPolicy = 'KEEP' | 'REINFER_CHANGED';

/** Which rubric the attempts are graded with. */
export type RetestRubricMode = 'PINNED' | 'CURRENT';

/** Why an attempt was not run, did not finish or was not applied. */
export type RetestReasonCode =
  | 'ADJUSTED_BY_PROFESSOR'
  | 'NOT_GRADED'
  | 'UNSUPPORTED_GRADING'
  | 'BASELINE_NOT_READY'
  | 'STILL_EVALUATING'
  | 'NOT_A_REPOSITORY_ATTEMPT'
  | 'DISPATCH_FAILED'
  | 'RUN_FAILED'
  | 'COURSE_CLOSED'
  | 'GRADE_CHANGED'
  | 'MINIMUMS_NOT_MET'
  | 'AI_UNAVAILABLE'
  | 'ADJUSTMENT_REFUSED';

/** Where an attempt is in its life inside a batch. */
export type RetestItemStatus =
  | 'QUEUED'
  | 'CLAIMED'
  | 'DISPATCHED'
  | 'SKIPPED'
  | 'FAILED'
  | 'UNCHANGED'
  | 'APPLIED'
  | 'SUPERSEDED'
  | 'EXCLUDED'
  | 'CONFLICT'
  | 'GRADED';

/** How a grade would move if the retest were applied. */
export type RetestChange = 'UP' | 'DOWN' | 'SAME' | 'NEW' | 'UNKNOWN';

/** Where the reinference of the AI criteria of an attempt graded by a plan stands. */
export type RetestAiState = 'AWAITING_AUTHORIZATION' | 'RUNNING' | 'READY' | 'UNAVAILABLE';

/** State of the re-correction run of an attempt. */
export type RetestRunStatus = 'PENDING' | 'COMPLETED' | 'NO_COMPILE' | 'ERROR';

/** One submitted attempt of the challenge, with what decides whether it can run again. */
export interface RetestCandidate {
  readonly attemptId: string;
  readonly studentId: string | null;
  readonly gradingKind: RetestGradingKind;
  readonly courseCohortId: string | null;
  readonly submittedSha: string;
  readonly testsShaUsed: string | null;
  readonly currentQuality: number | null;
  readonly currentRevision: number;
  /** Graded with other tests than the ones the challenge has now. */
  readonly outdated: boolean;
  readonly eligible: boolean;
  readonly skipReason: RetestReasonCode | null;
  /** Graded with another rubric than the one the challenge has now. */
  readonly rubricOutdated: boolean;
}

/** Answer of the list of candidates. */
export interface RetestCandidatesResponse {
  readonly candidates: readonly RetestCandidate[];
}

/** Answer of the list of batches: their headers, newest first, without attempts. */
export interface RetestBatchesResponse {
  readonly batches: readonly RetestBatch[];
}

/** Body that asks for a batch. Without `attemptIds` the batch takes every eligible outdated attempt. */
export interface CreateRetestRequest {
  readonly attemptIds?: readonly string[];
  readonly reason: string;
  readonly llmPolicy: RetestLlmPolicy;
  readonly rubricMode: RetestRubricMode;
}

/** What the batch counts, so the professor sees the effect before anything changes. */
export interface RetestSummary {
  readonly total: number;
  readonly waiting: number;
  readonly running: number;
  readonly ready: number;
  readonly rising: number;
  readonly falling: number;
  readonly unchanged: number;
  readonly noLongerCompiling: number;
  readonly failed: number;
  readonly skipped: number;
  readonly firstGraded: number;
  /** Attempts whose AI criteria wait for the professor to authorize the spend. */
  readonly awaitingAi: number;
  /** How many calls to the AI evaluator those attempts take in all. */
  readonly aiCalls: number;
  /** Nothing is waiting or running, so the batch can be confirmed. */
  readonly finished: boolean;
}

/** One attempt of a batch. */
export interface RetestItem {
  readonly attemptId: string;
  readonly gradingKind: RetestGradingKind;
  readonly status: RetestItemStatus;
  readonly reasonCode: RetestReasonCode | null;
  readonly previousQuality: number | null;
  readonly previousRevision: number | null;
  readonly runStatus: RetestRunStatus | null;
  readonly proposedQuality: number | null;
  readonly change: RetestChange;
  readonly regradeId: string | null;
  readonly adjustmentId: string | null;
  readonly aiState: RetestAiState | null;
  readonly aiCalls: number | null;
  /** Why it failed or was left out, when the backend has a bounded explanation. */
  readonly failureDetail: string | null;
}

/** A batch, with its summary and attempts once it was asked for. */
export interface RetestBatch {
  readonly batchId: string;
  readonly challengeId: string;
  readonly testsSha: string;
  readonly reason: string;
  readonly llmPolicy: RetestLlmPolicy;
  readonly rubricMode: RetestRubricMode;
  readonly requestedByUserId: string;
  readonly requestedAt: string;
  readonly confirmedByUserId: string | null;
  readonly confirmedAt: string | null;
  readonly summary: RetestSummary | null;
  readonly items: readonly RetestItem[] | null;
}

/** Body that confirms a batch, leaving some attempts out. */
export interface ConfirmRetestRequest {
  readonly excludedAttemptIds: readonly string[];
}

/** What a student may know about the revisions of a grade: that they happened, when and how many. */
export interface GradeReview {
  readonly reviewed: boolean;
  readonly reviewedAt: string | null;
  readonly reasonKind: GradeReviewReason | null;
  readonly reviewCount: number;
}

/** Why the grade was revised. */
export type GradeReviewReason = 'TESTS_CHANGED' | 'RUBRIC_CHANGED';

/** The reasons a candidate is skipped that the professor can still fix, so the screen offers the way out. */
export const RETRYABLE_SKIP_REASONS: readonly RetestReasonCode[] = [
  'BASELINE_NOT_READY',
  'STILL_EVALUATING',
];

/**
 * Tells whether an attempt can be chosen for a batch.
 * @param candidate the attempt
 * @returns true when the backend accepts it
 */
export const isSelectable = (candidate: RetestCandidate): boolean => candidate.eligible;

/**
 * Tells whether an attempt belongs to the default selection: eligible and graded with older tests or rubric.
 * @param candidate the attempt
 * @param includeRubric whether a rubric that is behind also counts, as with the current rubric mode
 * @returns true when "select all outdated" takes it
 */
export const isOutdated = (candidate: RetestCandidate, includeRubric: boolean): boolean =>
  candidate.eligible && (candidate.outdated || (includeRubric && candidate.rubricOutdated));

/**
 * Tells whether a failed item can be sent back to the queue: only a transient failure changes with a retry.
 * @param item the item of a batch
 * @returns true when the backend accepts a retry
 */
export const canRetry = (item: RetestItem): boolean =>
  item.status === 'FAILED' &&
  (item.reasonCode === 'DISPATCH_FAILED' ||
    item.reasonCode === 'RUN_FAILED' ||
    item.reasonCode === 'AI_UNAVAILABLE');

/**
 * Tells whether the batch is waiting for the professor to authorize the spend of the AI evaluator.
 * @param batch the batch
 * @returns true when at least one attempt waits for that authorization
 */
export const awaitsAiAuthorization = (batch: RetestBatch): boolean =>
  (batch.summary?.awaitingAi ?? 0) > 0;

/**
 * Tells whether the professor can confirm the batch now.
 * @param batch the batch
 * @returns true when it finished, nothing waits for the AI and it was not confirmed yet
 */
export const canConfirm = (batch: RetestBatch): boolean =>
  batch.confirmedAt === null && batch.summary?.finished === true && !awaitsAiAuthorization(batch);

/**
 * Tells whether the screen has to keep reading the batch: attempts are still running, or the AI reinference is.
 * @param batch the batch
 * @returns true while something can still change by itself
 */
export const isInProgress = (batch: RetestBatch): boolean => {
  if (batch.confirmedAt !== null) {
    return false;
  }
  const summary = batch.summary;
  if (summary === null || summary.waiting > 0 || summary.running > 0) {
    return true;
  }
  return (batch.items ?? []).some(item => item.aiState === 'RUNNING');
};
