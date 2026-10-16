import { PresentationMode } from './content-catalog.models';
import { GradeScale } from './grade-scale';

/**
 * One question of the student's attempt, without its correction key
 * (`StudentContentResponse.Question`). `type` stays a plain string: the
 * backend may know types this front cannot answer yet (e.g. `CLOZE`).
 */
export interface StudentQuestion {
  itemVersionId: number;
  statement: string;
  type: string;
  points: number;
  payload: unknown;
}

/** One saved answer: the question version and the student's free JSON response. */
export interface StudentAnswer {
  itemVersionId: number;
  response: unknown;
}

/** The last saved draft of the attempt. */
export interface StudentDraft {
  answers: StudentAnswer[];
  savedAt: string;
}

/**
 * What `GET /attempts/{attemptId}/student-view` returns (`StudentContentResponse`):
 * the questions in this student's own order, plus the draft if there is one.
 */
export interface StudentContent {
  contentId: string;
  questions: StudentQuestion[];
  draft: StudentDraft | null;
  /** HU74: how to show the attempt. Missing from an older backend, which means `CLASSIC`. */
  presentationMode?: PresentationMode;
  /** HU74: `FORWARD_ONLY` means each answer is fixed once passed; absent means `FREE`. */
  navigation?: 'FREE' | 'FORWARD_ONLY';
  /** HU74: the shape of the arcade level; absent means `WALKWAY`. */
  levelKind?: 'WALKWAY' | 'TOWER';
  /** HU71: the scale points and grades show in; absent means 100 (`gradeScaleOf`). */
  gradeScale?: GradeScale;
  /**
   * When the attempt closes (ISO-8601 UTC), the engine's time limit. Absent or null means no
   * limit. Not sent by the backend yet: it waits for the engine to pass its deadline on opening.
   */
  closesAt?: string | null;
  /** The backend's clock when it built this view, so the countdown does not trust the computer's. */
  serverTime?: string;
}

/** Body of `PUT /attempts/{attemptId}/draft` (`SaveDraftRequest`). */
export interface SaveDraftRequest {
  answers: StudentAnswer[];
}

/** What a draft save returns (`DraftSavedResponse`). */
export interface DraftSaved {
  savedAt: string;
}

/**
 * Where the attempt stands for the student (`AttemptResultStatus`, HU62),
 * resolved by the backend:
 * - `OPEN`: the student can still answer.
 * - `DEADLINE_PASSED`: the deadline passed but the attempt was not submitted;
 *   it can still be submitted, freezing what was saved before the deadline.
 * - `UNDER_REVIEW`: submitted, with questions a professor grades by hand.
 * - `GRADED`: graded, with the grade and the detail per question.
 * - `NO_ANSWERS`: submitted without any answer, so there is nothing to grade.
 * - `CORRECTION_EXPIRED` (HU82): the professor did not grade it in time and the
 *   engine closed the attempt without a grade.
 */
export type AttemptResultStatus =
  'OPEN' | 'DEADLINE_PASSED' | 'UNDER_REVIEW' | 'GRADED' | 'NO_ANSWERS' | 'CORRECTION_EXPIRED';

/**
 * What the student got in one graded question (`AttemptResultItem`). It
 * matches the student view by `itemVersionId`. `pointsObtained` goes from
 * `-pointsPossible` (penalized) to `pointsPossible`.
 */
export interface AttemptResultItem {
  itemVersionId: number;
  pointsObtained: number | null;
  pointsPossible: number;
}

/**
 * The state of the student's attempt (`AttemptResultResponse`), from
 * `POST /submit` or `GET /result`. There is no pass/fail: the engine owns the
 * threshold, this service only grades. `UNDER_REVIEW` includes partial item
 * scores, with null points for questions awaiting a teacher and no final grade.
 */
export interface AttemptResult {
  attemptId: string;
  status: AttemptResultStatus;
  submitted: boolean;
  correction: 'IMMEDIATE' | 'DEFERRED' | null;
  grade: number | null;
  submittedAt: string | null;
  items: AttemptResultItem[];
  /** HU71: the scale points and grades show in; absent means 100 (`gradeScaleOf`). */
  gradeScale?: GradeScale;
}
