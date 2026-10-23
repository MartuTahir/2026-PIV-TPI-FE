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
  /** HU34: The currently settled score out of 100, if this answer was already graded. */
  readonly currentScore?: number | null;
  /**
   * HU82: whether its correction deadline is close (12 h by default). The
   * instant itself is not sent: it would tell answers of the same submission
   * apart (HU56). What already expired is not in the queue.
   */
  readonly dueSoon: boolean;
  /** HU115: count of OPEN or CONTACTED integrity alerts for this answer. */
  readonly integrityFlags?: number;
}

/** How many answers wait for a grade in one content (HU36 extra). */
export interface PendingByContent {
  readonly contentId: string;
  readonly pending: number;
  /** HU82: when the closest correction of this content expires (ISO-8601 UTC), or null. */
  readonly nextDueAt: string | null;
}

/** The grade sent to `POST /corrections/{id}`, always out of 100. */
export interface SettleCorrectionRequest {
  readonly points: number;
  /** HU34: Mandatory reason when modifying an already settled grade. */
  readonly reason?: string | null;
}

/** The settled grade, and whether it was the last open answer of the challenge. */
export interface SettledCorrection {
  readonly correctionId: string;
  readonly pointsObtained: number;
  readonly challengeGraded: boolean;
}

/** An entry in the immutable audit trail of a manual correction (HU34). */
export interface CorrectionHistoryEntry {
  readonly historyId?: string | number;
  readonly correctionId: string;
  readonly previousScore: number | null;
  readonly newScore: number;
  readonly reason: string | null;
  readonly professorId?: string | null;
  readonly professorName?: string | null;
  readonly registeredAt?: string | null;
  readonly createdAt?: string | null;
}
