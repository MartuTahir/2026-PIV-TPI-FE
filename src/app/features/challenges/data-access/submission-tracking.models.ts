import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { RosterStudent } from '../../courses/data-access/roster.models';
import { Challenge } from '../types/challenge-response';

export interface TrackingContext {
  challengeId: string;
  cohortId: string;
}

/** Wire fields after the application's snake_case interceptor. */
export interface TrackingAttempt {
  attemptId: string;
  challengeId: string;
  studentId: string;
  courseId: string;
  attemptNumber: number | null;
  category: string;
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  score: number | null;
  verdict: string | null;
  closureReason: string | null;
}

export interface TrackingSnapshot {
  context: TrackingContext;
  challenge: Challenge;
  cohort: CourseCohortDetail;
  attempts: TrackingAttempt[];
  enrollments: EnrollmentResponse[];
  roster: RosterStudent[];
}

export interface TrackingRow {
  id: string;
  studentId: string;
  name: string | null;
  studentNumber: string | null;
  enrolled: boolean;
  attempt: TrackingAttempt | null;
}

export type TrackingState =
  | 'notStarted'
  | 'provisioning'
  | 'solving'
  | 'awaitingCorrection'
  | 'passed'
  | 'notPassed'
  | 'completed'
  | 'cancelled'
  | 'expired'
  | 'abandoned'
  | 'failed'
  | 'unknown';

export function trackingState(attempt: TrackingAttempt | null): TrackingState {
  if (!attempt) return 'notStarted';
  switch (attempt.status) {
    case 'PROVISIONING':
      return 'provisioning';
    case 'STARTED':
      return 'solving';
    case 'SUBMITTED':
    case 'EVALUATING':
      return 'awaitingCorrection';
    case 'COMPLETED':
      return attempt.verdict === 'PASSED'
        ? 'passed'
        : attempt.verdict === 'FAILED'
          ? 'notPassed'
          : 'completed';
    case 'FAILED':
      return attempt.closureReason === 'CANCELLED'
        ? 'cancelled'
        : attempt.closureReason === 'EXPIRED'
          ? 'expired'
          : attempt.closureReason === 'ABANDONED'
            ? 'abandoned'
            : 'failed';
    default:
      return 'unknown';
  }
}

export function canAnnulAttempt(attempt: TrackingAttempt | null): boolean {
  return (
    !!attempt && ['PROVISIONING', 'STARTED', 'SUBMITTED', 'EVALUATING'].includes(attempt.status)
  );
}

/** One row per attempt; validated active students without attempts also remain visible. */
export function trackingRows(snapshot: TrackingSnapshot): TrackingRow[] {
  const students = new Map<string, EnrollmentResponse>();
  for (const enrollment of snapshot.enrollments) {
    if (enrollment.courseCohortId !== snapshot.context.cohortId) continue;
    const previous = students.get(enrollment.studentId);
    if (!previous || enrollment.createdAt > previous.createdAt) {
      students.set(enrollment.studentId, enrollment);
    }
  }
  const roster = new Map(snapshot.roster.map(student => [student.studentNumber, student]));
  const rows: TrackingRow[] = [];
  const attempted = new Set<string>();
  const identity = (studentId: string): Omit<TrackingRow, 'id' | 'attempt'> => {
    const enrollment = students.get(studentId);
    const studentNumber = enrollment?.studentNumber ?? null;
    const student = studentNumber ? roster.get(studentNumber) : undefined;
    const name = [student?.firstName, student?.lastName].filter(Boolean).join(' ').trim();
    return {
      studentId,
      name: name || null,
      studentNumber,
      enrolled: enrollment?.active === true && enrollment.status === 'VALIDATED',
    };
  };
  for (const attempt of snapshot.attempts) {
    if (
      attempt.challengeId !== snapshot.context.challengeId ||
      attempt.courseId !== snapshot.context.cohortId
    )
      continue;
    attempted.add(attempt.studentId);
    rows.push({ id: attempt.attemptId, ...identity(attempt.studentId), attempt });
  }
  for (const [studentId, enrollment] of students) {
    if (!attempted.has(studentId) && enrollment.active && enrollment.status === 'VALIDATED') {
      rows.push({ id: 'student-' + studentId, ...identity(studentId), attempt: null });
    }
  }
  return rows;
}

/** Summary counts people, never attempts. Null sequence numbers must not sort recovery attempts last. */
export function trackingSummary(rows: TrackingRow[]): {
  total: number;
  solving: number;
  finished: number;
  notStarted: number;
  pending: number;
  other: number;
} {
  const latest = new Map<string, TrackingRow>();
  for (const row of rows) {
    const previous = latest.get(row.studentId);
    const timestamp = (item: TrackingRow): string =>
      item.attempt?.startedAt ?? item.attempt?.completedAt ?? '';
    const preparing = (item: TrackingRow): boolean =>
      item.attempt?.status === 'PROVISIONING' && !item.attempt.startedAt;
    if (
      !previous ||
      preparing(row) ||
      (!preparing(previous) && timestamp(row) > timestamp(previous))
    ) {
      latest.set(row.studentId, row);
    }
  }
  const result = {
    total: latest.size,
    solving: 0,
    finished: 0,
    notStarted: 0,
    pending: 0,
    other: 0,
  };
  for (const row of latest.values()) {
    if (!row.attempt) result.notStarted++;
    else if (['PROVISIONING', 'STARTED'].includes(row.attempt.status)) result.solving++;
    else if (['SUBMITTED', 'EVALUATING'].includes(row.attempt.status)) result.pending++;
    else if (['COMPLETED', 'FAILED'].includes(row.attempt.status)) result.finished++;
    else result.other++;
  }
  return result;
}
