import { GradeScale } from './grade-scale';

/**
 * An open answer waiting for the professor's grade (HU36 CA1). It never carries
 * who the student is nor which attempt it came from (HU56): the answer is only
 * identified by `correctionId`.
 */
export interface PendingCorrection {
  readonly correctionId: string;
  readonly contentId: string;
  readonly statement: string;
  readonly instructions: string | null;
  readonly rubric: string | null;
  /** The question's maximum score, always out of 100. */
  readonly points: number;
  readonly answer: string | null;
  /** HU71: the scale the professor reads and enters grades in, 10 or 100. */
  readonly gradeScale: GradeScale;
}

/** How many answers wait for a grade in one content (HU36 extra). */
export interface PendingByContent {
  readonly contentId: string;
  readonly pending: number;
}

/** The grade sent to `POST /corrections/{id}`, always out of 100. */
export interface SettleCorrectionRequest {
  readonly points: number;
}

/** The settled grade, and whether it was the last open answer of the challenge. */
export interface SettledCorrection {
  readonly correctionId: string;
  readonly pointsObtained: number;
  readonly challengeGraded: boolean;
}
