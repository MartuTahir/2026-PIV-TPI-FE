import { describe, expect, it } from 'vitest';

import {
  CourseGradeMatrix,
  CourseGradeMatrixCell,
  CourseGradeMatrixRow,
  GradebookColumn,
  GradebookSnapshot,
  GradebookStudent,
} from './cohort-grades.models';
import {
  GRADES_SUMMARY_LOCAL_STUDENT_LIMIT,
  exceedsLocalSummaryLimit,
  summarizeGradebook,
} from './cohort-grades-summary.view';

const column = (challengeId: string, mandatory = true): GradebookColumn => ({
  challengeId,
  title: 'Challenge ' + challengeId,
  sectionId: 's1',
  sectionName: 'Unit 1',
  mandatory,
  approvalThreshold: null,
});

const student = (userId: string): GradebookStudent => ({
  userId,
  fullName: 'Student ' + userId,
  studentNumber: null,
  groupIds: [],
});

const cell = (
  challengeId: string,
  overrides: Partial<CourseGradeMatrixCell> = {},
): CourseGradeMatrixCell => ({
  challengeId,
  countedScore: null,
  countedAttemptId: null,
  verdict: null,
  status: 'NOT_STARTED',
  attemptsUsed: 0,
  pendingCorrection: false,
  ...overrides,
});

const row = (
  studentId: string,
  status: CourseGradeMatrixRow['status'],
  finalScore: number | null,
  cells: CourseGradeMatrixCell[] = [],
): CourseGradeMatrixRow => ({ studentId, status, finalScore, cells });

const matrix = (rows: CourseGradeMatrixRow[]): CourseGradeMatrix => ({
  courseId: 'cohort-1',
  calculatedAt: '2026-10-31T10:00:00',
  rule: 'AVERAGE_MANDATORY',
  approvalThreshold: 60,
  challenges: [],
  rows,
});

const snapshot = (
  students: string[],
  columns: GradebookColumn[],
  rows: CourseGradeMatrixRow[] | null,
): GradebookSnapshot => ({
  columns,
  students: students.map(student),
  matrix: rows ? matrix(rows) : null,
});

const passed = (
  challengeId: string,
  score: number,
  extra: Partial<CourseGradeMatrixCell> = {},
): CourseGradeMatrixCell =>
  cell(challengeId, {
    countedScore: score,
    verdict: 'PASSED',
    status: 'COMPLETED',
    attemptsUsed: 1,
    ...extra,
  });

const failed = (challengeId: string, score: number, attemptsUsed = 1): CourseGradeMatrixCell =>
  cell(challengeId, { countedScore: score, verdict: 'FAILED', status: 'FAILED', attemptsUsed });

describe('summarizeGradebook', () => {
  it('summarizeGradebook_countsEveryRosterStudentInOneCourseStatus', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c', 'd'],
        [column('c1')],
        [
          row('a', 'APPROVED', 80),
          row('b', 'FAILED', 40),
          row('c', 'IN_PROGRESS', null),
          row('stranger', 'APPROVED', 90),
        ],
      ),
    );

    expect(view.students).toMatchObject({
      total: 4,
      approved: 1,
      failed: 1,
      inProgress: 1,
      notStarted: 1, // d has no Motor row: never started
    });
    const { approved, failed: f, inProgress, notStarted, total } = view.students;
    expect(approved + f + inProgress + notStarted).toBe(total);
  });

  it('summarizeGradebook_scoreStatsIgnoreStudentsWithoutFinalScore', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c', 'd'],
        [column('c1')],
        [row('a', 'APPROVED', 90), row('b', 'FAILED', 30), row('c', 'IN_PROGRESS', null)],
      ),
    );

    expect(view.finalScore.average).toBe(60);
    expect(view.finalScore.median).toBe(60);
  });

  it('summarizeGradebook_scoreStatsIgnoreStudentsWithUndefinedFinalScore', () => {
    const rowWithUndefined = {
      studentId: 'c',
      status: 'IN_PROGRESS' as const,
      finalScore: undefined as unknown as number,
      cells: [],
    };
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c'],
        [column('c1')],
        [row('a', 'APPROVED', 90), row('b', 'FAILED', 30), rowWithUndefined],
      ),
    );

    expect(view.finalScore.average).toBe(60);
    expect(view.finalScore.median).toBe(60);
    expect(view.finalScore.distribution['80-100']).toBe(1);
  });

  it('summarizeGradebook_medianOfOddCountIsTheMiddleValue', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c'],
        [column('c1')],
        [row('a', 'APPROVED', 100), row('b', 'APPROVED', 70), row('c', 'FAILED', 10)],
      ),
    );

    expect(view.finalScore.median).toBe(70);
  });

  it('summarizeGradebook_distributionPutsEachScoreInItsBucketAndCountsOneHundredLast', () => {
    const scores = [0, 19, 20, 39.9, 40, 59, 60, 79, 80, 100];
    const ids = scores.map((_, index) => 's' + index);
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ids,
        [column('c1')],
        scores.map((score, index) => row(ids[index], 'IN_PROGRESS', score)),
      ),
    );

    expect(view.finalScore.distribution).toEqual({
      '0-19': 2,
      '20-39': 2,
      '40-59': 2,
      '60-79': 2,
      '80-100': 2,
    });
  });

  it('summarizeGradebook_withoutScoresAveragesAreNullNotZero', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c1')], [row('a', 'IN_PROGRESS', null)]),
    );

    expect(view.finalScore.average).toBeNull();
    expect(view.finalScore.median).toBeNull();
  });

  it('summarizeGradebook_challengeApprovalRateUsesOnlyStudentsWithAVerdict', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c', 'd'],
        [column('c1')],
        [
          row('a', 'APPROVED', 80, [passed('c1', 80)]),
          row('b', 'APPROVED', 70, [passed('c1', 70)]),
          row('c', 'FAILED', 30, [failed('c1', 30)]),
          row('d', 'IN_PROGRESS', null, [cell('c1', { status: 'IN_PROGRESS', attemptsUsed: 1 })]),
        ],
      ),
    );

    expect(view.challenges[0].approvalRatePct).toBeCloseTo(66.7, 1);
  });

  it('summarizeGradebook_challengeNobodyGradedHasNullRateInsteadOfZero', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c1')], [row('a', 'NOT_STARTED', null)]),
    );

    expect(view.challenges[0].approvalRatePct).toBeNull();
    expect(view.challenges[0].averageAttempts).toBeNull();
  });

  it('summarizeGradebook_averageAttemptsIgnoresCellsNobodyTried', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b', 'c'],
        [column('c1')],
        [
          row('a', 'APPROVED', 80, [passed('c1', 80, { attemptsUsed: 1 })]),
          row('b', 'FAILED', 30, [failed('c1', 30, 3)]),
          row('c', 'NOT_STARTED', null, [cell('c1', { attemptsUsed: 0 })]),
        ],
      ),
    );

    expect(view.challenges[0].averageAttempts).toBe(2);
  });

  it('summarizeGradebook_pendingCorrectionCountsStudentsPerChallengeAndAttemptsInTheCourse', () => {
    const waiting = cell('c1', { status: 'IN_PROGRESS', attemptsUsed: 1, pendingCorrection: true });
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b'],
        [column('c1'), column('c2')],
        [
          row('a', 'IN_PROGRESS', null, [waiting, cell('c2', { ...waiting, challengeId: 'c2' })]),
          row('b', 'IN_PROGRESS', null, [waiting]),
        ],
      ),
    );

    expect(view.challenges.map(challenge => challenge.pendingCorrection)).toEqual([2, 1]);
    expect(view.students.pendingCorrectionAttempts).toBe(3);
  });

  it('summarizeGradebook_lateSubmissionsCountsLateCellsAndNamesItsSource', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(
        ['a', 'b'],
        [column('c1')],
        [
          row('a', 'APPROVED', 80, [passed('c1', 80, { late: true })]),
          row('b', 'APPROVED', 90, [passed('c1', 90, { late: false })]),
        ],
      ),
    );

    expect(view.challenges[0].lateSubmissions).toBe(1);
    expect(view.source).toBe('local');
  });

  it('summarizeGradebook_whenMotorDoesNotReportLateTheCountIsNullNotZero', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c1')], [row('a', 'APPROVED', 80, [passed('c1', 80)])]),
    );

    expect(view.challenges[0].lateSubmissions).toBeNull();
  });

  it('summarizeGradebook_fieldsMotorOnlyKnowsViaE1AreNullLocally', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c1')], [row('a', 'APPROVED', 80, [passed('c1', 80)])]),
    );

    expect(view.challenges[0].avgResolutionSeconds).toBeNull();
    expect(view.challenges[0].annulledAttempts).toBeNull();
  });

  it('summarizeGradebook_keepsChallengesInColumnOrderWithTheirMandatoryFlag', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c2', false), column('c1', true)], [row('a', 'NOT_STARTED', null)]),
    );

    expect(view.challenges.map(challenge => [challenge.challengeId, challenge.mandatory])).toEqual([
      ['c2', false],
      ['c1', true],
    ]);
  });

  it('summarizeGradebook_noStudentsOrNoChallengesIsNoData', () => {
    expect(summarizeGradebook('cohort-1', snapshot([], [column('c1')], [])).status).toBe('NO_DATA');
    expect(summarizeGradebook('cohort-1', snapshot(['a'], [], null)).status).toBe('NO_DATA');
    expect(
      summarizeGradebook(
        'cohort-1',
        snapshot(['a'], [column('c1')], [row('a', 'NOT_STARTED', null)]),
      ).status,
    ).toBe('AVAILABLE');
  });

  it('summarizeGradebook_carriesRuleThresholdAndGenerationTimeFromMotor', () => {
    const view = summarizeGradebook(
      'cohort-1',
      snapshot(['a'], [column('c1')], [row('a', 'NOT_STARTED', null)]),
    );

    expect(view).toMatchObject({
      courseId: 'cohort-1',
      rule: 'AVERAGE_MANDATORY',
      approvalThreshold: 60,
      generatedAt: '2026-10-31T10:00:00',
    });
  });

  it('summarizeGradebook_withoutMatrixStillCountsTheRosterAsNotStarted', () => {
    const view = summarizeGradebook('cohort-1', snapshot(['a', 'b'], [], null));

    expect(view.students).toMatchObject({ total: 2, notStarted: 2 });
    expect(view.rule).toBeNull();
    expect(view.approvalThreshold).toBeNull();
  });
});

describe('exceedsLocalSummaryLimit', () => {
  it('exceedsLocalSummaryLimit_warnsOnlyAboveTheLimit', () => {
    expect(exceedsLocalSummaryLimit(GRADES_SUMMARY_LOCAL_STUDENT_LIMIT)).toBe(false);
    expect(exceedsLocalSummaryLimit(GRADES_SUMMARY_LOCAL_STUDENT_LIMIT + 1)).toBe(true);
  });
});
