import { ReviewAnswerLine, ReviewOutcome } from './attempt-review.models';
import { GradeScale } from './grade-scale';

/**
 * The professor's view of one delivered attempt, and the calls that rectify its grades. Wire
 * values are snake_case and reach these camelCase fields through the case converter. Every grade
 * and every point travels on 100 (D15): the scale is presentation only.
 *
 * Fields marked TODO-WIRE are not confirmed by the backend yet; the page reads them with a
 * fallback so it still opens when the backend does not send them.
 */

/** Base of the theoretical challenges endpoints, relative to the API base. */
const THEORY_PATH = '/theoretical-challenge';

/** Longest reason the back accepts for a grade change (`reason`, optional). */
export const RECTIFICATION_REASON_MAX_LENGTH = 2000;

/**
 * Builds the endpoint of the professor's view of an attempt.
 * @param attemptId the attempt, as the route carries it
 * @returns the `GET /attempts/{attemptId}/teacher-review` endpoint
 */
export const teacherReviewEndpoint = (attemptId: string): string =>
  `${THEORY_PATH}/attempts/${encodeURIComponent(attemptId)}/teacher-review`;

/**
 * Builds the endpoint of the grade rectifications of an evaluation.
 * @param evaluationId the evaluation (the id the `/corrections` endpoints use)
 * @returns the `GET /corrections/{id}/rectifications` endpoint
 */
export const rectificationsEndpoint = (evaluationId: string): string =>
  `${THEORY_PATH}/corrections/${encodeURIComponent(evaluationId)}/rectifications`;

/**
 * Builds the endpoint that sets the total grade of an evaluation.
 * @param evaluationId the evaluation (the id the `/corrections` endpoints use)
 * @returns the `POST /corrections/{id}/total-grade` endpoint
 */
export const totalGradeEndpoint = (evaluationId: string): string =>
  `${THEORY_PATH}/corrections/${encodeURIComponent(evaluationId)}/total-grade`;

/** Where a grade change came from. Unknown values read as a generic change. */
export type RectificationOrigin =
  'PER_QUESTION' | 'TOTAL_ADJUSTMENT' | 'RECALCULATION' | 'INTEGRITY';

/** One integrity alert of the attempt, read in the professor's language by its code. */
export interface TeacherIntegrityFlag {
  /** TODO-WIRE: the wire name of the alert id; not used by this screen yet. */
  readonly flagId?: string;
  /** The alert code, the key of `integrity.codes.<code>`. */
  readonly code: string;
  /** TODO-WIRE: the alert status (`OPEN`, `CONTACTED`, ...). */
  readonly status?: string | null;
}

/** One question of the professor's view: the student's answer, the key and the points. */
export interface TeacherReviewQuestion {
  /**
   * TODO-WIRE: the correction of this answer, the id `POST /corrections/{id}` takes to change
   * its points. Null when the answer has no correction (nothing to change from here).
   */
  readonly correctionId: string | null;
  readonly position: number;
  readonly itemVersionId: number;
  readonly statement: string;
  readonly typeLabel: string;
  /** False when the student left the question blank; then `lines` is empty. */
  readonly answered: boolean;
  readonly lines: readonly ReviewAnswerLine[];
  /**
   * TODO-WIRE: the correct answer, readable. Only meaningful with `answersRevealed`; null otherwise.
   */
  readonly answerKey: readonly ReviewAnswerLine[] | null;
  readonly outcome: ReviewOutcome;
  /** Points obtained on 100, or null while nobody graded the answer. */
  readonly pointsObtained: number | null;
  /** The question's maximum on 100. */
  readonly pointsPossible: number;
  readonly teacherFeedback: string | null;
}

/** The professor's view of a delivered attempt (`GET .../teacher-review`). */
export interface TeacherAttemptReview {
  readonly attemptId: string;
  /** TODO-WIRE: the evaluation id, used by `total-grade` and `rectifications`. */
  readonly evaluationId: string | null;
  /** TODO-WIRE: the student's display name; the page falls back to a generic label. */
  readonly studentName?: string | null;
  /** TODO-WIRE: the status of the attempt (`GRADED`, `UNDER_REVIEW`, ...). */
  readonly status?: string | null;
  /** HU71: the scale grades are shown in; absent means 100. */
  readonly gradeScale: GradeScale | null;
  /** TODO-WIRE: whether the correct answers come in `answerKey` for this professor. */
  readonly answersRevealed: boolean;
  /** The grade the attempt has now, on 100, or null while there is none. */
  readonly effectiveGrade: number | null;
  /** True when a professor set the total by hand instead of the sum of the questions. */
  readonly manuallyAdjusted: boolean;
  readonly integrityFlags: readonly TeacherIntegrityFlag[];
  readonly questions: readonly TeacherReviewQuestion[];
}

/** One entry of the history of grade changes of an evaluation. */
export interface GradeRectification {
  /** TODO-WIRE: the grade before the change, on 100; null when there was none. */
  readonly previousGrade: number | null;
  /** The grade after the change, on 100. */
  readonly newGrade: number;
  /** The reason typed, or null when none was indicated (it is optional). */
  readonly reason: string | null;
  /** TODO-WIRE: who made the change, as a display name. */
  readonly professorName?: string | null;
  readonly origin: RectificationOrigin | (string & {});
  /** TODO-WIRE: when the change was registered (ISO-8601 UTC). */
  readonly registeredAt?: string | null;
}

/** The body of `POST /corrections/{id}/total-grade`. The reason is left out when blank. */
export interface TotalGradeRequest {
  /** The total on 100. */
  readonly grade: number;
  readonly reason?: string;
}

/** What `POST /corrections/{id}/total-grade` answers. */
export interface TotalGradeResponse {
  /** The grade now in force, on 100. */
  readonly grade: number;
  /** TODO-WIRE: the revision number of the grade after the change. */
  readonly gradeRevision: number;
  /** TODO-WIRE: the id of the audit row the change left. */
  readonly auditId: string | number;
  /** False when the value sent was already the grade in force. */
  readonly changed: boolean;
}

/** The origins the screen names, by its i18n key suffix. */
export const KNOWN_RECTIFICATION_ORIGINS: readonly RectificationOrigin[] = [
  'PER_QUESTION',
  'TOTAL_ADJUSTMENT',
  'RECALCULATION',
  'INTEGRITY',
];
