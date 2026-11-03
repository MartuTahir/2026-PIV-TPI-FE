import {
  CourseGradeMatrixCell,
  CourseGradeMatrixRow,
  CourseGradeStatus,
  GradebookSnapshot,
} from './cohort-grades.models';
import { gradeCellState } from './cohort-grades.view';
import {
  CourseGradesSummaryView,
  FINAL_SCORE_BUCKETS,
  FinalScoreBucket,
  GradesSummaryChallenge,
  GradesSummaryFinalScore,
} from './cohort-grades-summary.models';

/**
 * Above this many students the local summary warns that it adds up the whole cohort in the browser.
 * It matches the 200 ids per request that E1 accepts: above it E1 answers 400, so for those cohorts
 * the local sum is the only source, not a fallback to remove.
 */
export const GRADES_SUMMARY_LOCAL_STUDENT_LIMIT = 200;

/** Students the compact heatmap of the summary draws; the whole list lives in the gradebook. */
export const HEATMAP_PAGE_SIZE = 10;

export function exceedsLocalSummaryLimit(studentCount: number): boolean {
  return studentCount > GRADES_SUMMARY_LOCAL_STUDENT_LIMIT;
}

const mean = (values: number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

function median(values: number[]): number | null {
  if (!values.length) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Upper bounds (exclusive) of the first four buckets; everything else is the last one. The labels
 * are the keys E1 answers (`0-19`, `20-39`, ...), so a decimal such as 19.5 falls in `0-19`: each
 * bucket is the half-open range from its lower label up to the next one, and `80-100` includes 100.
 */
const BUCKET_UPPER_BOUNDS = [20, 40, 60, 80];

function bucketOf(score: number): FinalScoreBucket {
  const index = BUCKET_UPPER_BOUNDS.findIndex(bound => score < bound);
  return FINAL_SCORE_BUCKETS[index === -1 ? FINAL_SCORE_BUCKETS.length - 1 : index];
}

function finalScoreOf(scores: number[]): GradesSummaryFinalScore {
  const distribution = Object.fromEntries(FINAL_SCORE_BUCKETS.map(bucket => [bucket, 0])) as Record<
    FinalScoreBucket,
    number
  >;
  for (const score of scores) {
    distribution[bucketOf(score)]++;
  }
  return { average: mean(scores), median: median(scores), distribution };
}

function challengeSummary(
  challengeId: string,
  title: string,
  mandatory: boolean,
  cells: CourseGradeMatrixCell[],
): GradesSummaryChallenge {
  const states = cells.map(gradeCellState);
  const passed = states.filter(state => state === 'passed').length;
  const graded = passed + states.filter(state => state === 'failed').length;
  const attempts = cells.map(cell => cell.attemptsUsed ?? 0).filter(used => used > 0);
  const reportsLate = cells.some(cell => typeof cell.late === 'boolean');
  return {
    challengeId,
    title,
    mandatory,
    approvalRatePct: graded ? (passed / graded) * 100 : null,
    averageAttempts: mean(attempts),
    avgResolutionSeconds: null,
    lateSubmissions: reportsLate ? cells.filter(cell => cell.late === true).length : null,
    pendingCorrection: states.filter(state => state === 'pendingCorrection').length,
    annulledAttempts: null,
  };
}

/**
 * Summary of the cohort computed from the gradebook (roster + Motor's matrix), in the same shape E1
 * will answer. Only the roster students count; Motor rows of anyone else are ignored, and a student
 * without a Motor row has not started. A student without a final score stays out of the score stats
 * so the average does not drop for those who have not been graded.
 *
 * shortcut: `pendingCorrectionAttempts` counts cells waiting for a correction (one counted attempt
 * per cell), and avgResolutionSeconds/annulledAttempts are null; use E1 for cohorts of up to 200
 * students when it exists, and keep this for the larger ones.
 */
export function summarizeGradebook(
  courseId: string,
  snapshot: GradebookSnapshot,
): CourseGradesSummaryView {
  const { columns, students, matrix } = snapshot;
  const rowsByStudent = new Map<string, CourseGradeMatrixRow>(
    (matrix?.rows ?? []).map(row => [row.studentId, row]),
  );
  const rows = students.map(student => rowsByStudent.get(student.userId));

  const counts: Record<CourseGradeStatus, number> = {
    APPROVED: 0,
    FAILED: 0,
    IN_PROGRESS: 0,
    NOT_STARTED: 0,
  };
  for (const row of rows) {
    counts[row?.status ?? 'NOT_STARTED']++;
  }

  // One pass over every cell, so a big cohort does not scan the whole matrix once per challenge.
  const cellsByChallenge = new Map<string, CourseGradeMatrixCell[]>();
  for (const row of rows) {
    for (const cell of row?.cells ?? []) {
      const cells = cellsByChallenge.get(cell.challengeId);
      if (cells) {
        cells.push(cell);
      } else {
        cellsByChallenge.set(cell.challengeId, [cell]);
      }
    }
  }

  const challenges = columns.map(column =>
    challengeSummary(
      column.challengeId,
      column.title,
      column.mandatory,
      cellsByChallenge.get(column.challengeId) ?? [],
    ),
  );

  return {
    courseId,
    generatedAt: matrix?.calculatedAt ?? null,
    status: students.length > 0 && columns.length > 0 ? 'AVAILABLE' : 'NO_DATA',
    source: 'local',
    rule: matrix?.rule ?? null,
    approvalThreshold: matrix?.approvalThreshold ?? null,
    students: {
      total: students.length,
      approved: counts.APPROVED,
      failed: counts.FAILED,
      inProgress: counts.IN_PROGRESS,
      notStarted: counts.NOT_STARTED,
      pendingCorrectionAttempts: challenges.reduce(
        (sum, challenge) => sum + challenge.pendingCorrection,
        0,
      ),
    },
    finalScore: finalScoreOf(
      rows.flatMap(row =>
        typeof row?.finalScore === 'number' && Number.isFinite(row.finalScore)
          ? [row.finalScore]
          : [],
      ),
    ),
    challenges,
  };
}
