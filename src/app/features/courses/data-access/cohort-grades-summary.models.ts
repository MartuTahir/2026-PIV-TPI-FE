import { CourseGradeRule, GradebookColumn, GradebookRow } from './cohort-grades.models';

/**
 * Grades summary of a course cohort (course dashboard, "Resumen" tab).
 *
 * This is the camelCase shape of Motor's `GET /courses/{courseId}/grades/summary` (contract E1,
 * tpi-backoffice#287). Motor has not built it yet, so today the view is computed from the gradebook
 * (`/grades/matrix` + roster). When E1 exists only the source changes and the components do not,
 * but E1 serves cohorts of up to 200 students only, so the local sum stays for the larger ones.
 */

/** Where the numbers come from; the UI labels late submissions with it, as the two rules may differ. */
export type GradesSummarySource = 'local' | 'engine';

/** `NO_DATA` means no student or no challenge to grade, not an error. */
export type GradesSummaryStatus = 'AVAILABLE' | 'NO_DATA';

/** Buckets of the final score distribution; the last one includes 100. */
export const FINAL_SCORE_BUCKETS = ['0-19', '20-39', '40-59', '60-79', '80-100'] as const;
export type FinalScoreBucket = (typeof FINAL_SCORE_BUCKETS)[number];

/** Students of the cohort by course status. The four states add up to `total`. */
export interface GradesSummaryStudents {
  total: number;
  approved: number;
  failed: number;
  inProgress: number;
  notStarted: number;
  /** Attempts waiting for a manual correction. */
  pendingCorrectionAttempts: number;
}

/** Final score of the students that have one; `null` when nobody does. */
export interface GradesSummaryFinalScore {
  average: number | null;
  median: number | null;
  distribution: Record<FinalScoreBucket, number>;
}

/** One challenge of the cohort; a `null` metric means "not known", never zero. */
export interface GradesSummaryChallenge {
  challengeId: string;
  title: string;
  mandatory: boolean;
  /** Passed over passed + failed students; `null` when nobody has a verdict yet. */
  approvalRatePct: number | null;
  averageAttempts: number | null;
  /** Only E1 knows it. */
  avgResolutionSeconds: number | null;
  /** `null` when the source does not report it. */
  lateSubmissions: number | null;
  /** Students waiting for a correction in this challenge. */
  pendingCorrection: number;
  /** Only E1 knows it. */
  annulledAttempts: number | null;
}

/**
 * Student-by-challenge grades for the heatmap. E1 does not answer them (they are per student), so
 * they always come from the gradebook, whatever source the numbers of the summary use.
 */
export interface GradesSummaryGradebook {
  columns: GradebookColumn[];
  rows: GradebookRow[];
}

export interface CourseGradesSummaryView {
  courseId: string;
  generatedAt: string | null;
  status: GradesSummaryStatus;
  source: GradesSummarySource;
  rule: CourseGradeRule | null;
  approvalThreshold: number | null;
  students: GradesSummaryStudents;
  finalScore: GradesSummaryFinalScore;
  challenges: GradesSummaryChallenge[];
}
