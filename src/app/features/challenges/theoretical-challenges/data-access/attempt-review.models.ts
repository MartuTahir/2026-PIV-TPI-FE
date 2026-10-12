/** How one question of the review went. `pending` also covers a question the result does not list. */
export type ReviewOutcome = 'correct' | 'partial' | 'incorrect' | 'penalized' | 'pending';

/**
 * One piece of what the student answered. `label` names the part when the question has several
 * (a blank, a gap, a pair); `text` is already the readable answer.
 */
export interface ReviewAnswerLine {
  label: string | null;
  text: string;
}

/** A variable drawn for a calculated question, shown as `name = value`. */
export interface ReviewVariable {
  name: string;
  text: string;
}

/** One question of the review, with the student's answer and how it went. */
export interface ReviewQuestion {
  position: number;
  itemVersionId: number;
  statement: string;
  type: string;
  typeLabel: string;
  /** Variables drawn for this attempt; empty for any question that is not calculated. */
  variables: ReviewVariable[];
  /** False when the student left the question blank; then `lines` is empty. */
  answered: boolean;
  lines: ReviewAnswerLine[];
  outcome: ReviewOutcome;
  /** Points obtained, already in the scale of the content; null while a professor has not graded it. */
  pointsObtained: string | null;
  /** What the question was worth, in the scale of the content. */
  pointsPossible: string;
}

/** What the "Ver mis respuestas" screen shows: the attempt state plus a row per question. */
export interface AttemptReview {
  attemptId: string;
  status: string;
  submitted: boolean;
  /** The final grade in the scale of the content, or null while there is none. */
  grade: string | null;
  scale: number;
  correctCount: number;
  questions: ReviewQuestion[];
}
