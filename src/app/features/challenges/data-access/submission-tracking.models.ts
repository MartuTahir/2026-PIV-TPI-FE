import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { RosterStudent } from '../../courses/data-access/roster.models';
import { ChallengeVariant } from '../practical-challenges/data-access/challenge-variants.models';
import { ChallengeType } from '../types/challenge-response';

/** Header of the tracked challenge, assembled from the catalogue and the owned versions. */
export interface TrackingChallenge {
  id: string;
  title: string | null;
  currentVersion: number | null;
  type: ChallengeType;
}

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
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  score: number | null;
  /** Score that counts after the retry penalty (G09-HU41); null when it does not apply. */
  effectiveScore: number | null;
  verdict: string | null;
  closureReason: string | null;
  /** Submission after the effective deadline (G09-HU33). */
  late: boolean;
  /** Variant of the pool the student drew (F4); equals `challengeId` when the challenge has no pool. */
  variantId?: string;
}

/** An attempt ran on a variant of its base: its variant id is not the base id. */
export function isVariantAttempt(
  attempt: Pick<TrackingAttempt, 'challengeId' | 'variantId'>,
): boolean {
  return !!attempt.variantId && attempt.variantId !== attempt.challengeId;
}

/**
 * The `GET` that lists every attempt of a challenge in a course, whoever made it: Motor's professor
 * view, which names the student of each attempt.
 * @param cohortId the course
 * @param challengeId the challenge
 * @returns the endpoint
 */
export const courseAttemptsEndpoint = (cohortId: string, challengeId: string): string =>
  `/engine-challenge/courses/${encodeURIComponent(cohortId)}/challenges/${encodeURIComponent(challengeId)}/attempts`;

/** An item of that list; what Motor does not send is absent. */
export type CourseAttemptItem = Pick<TrackingAttempt, 'attemptId' | 'studentId' | 'status'> &
  Partial<
    Pick<
      TrackingAttempt,
      | 'attemptNumber'
      | 'startedAt'
      | 'submittedAt'
      | 'completedAt'
      | 'score'
      | 'effectiveScore'
      | 'verdict'
      | 'closureReason'
      | 'late'
      | 'variantId'
      | 'challengeId'
    >
  >;

export interface TrackingSnapshot {
  context: TrackingContext;
  challenge: TrackingChallenge;
  cohort: CourseCohortDetail;
  attempts: TrackingAttempt[];
  enrollments: EnrollmentResponse[];
  roster: RosterStudent[];
  /** The official roster failed, so names are unavailable but attempts remain valid. */
  rosterUnavailable: boolean;
  /**
   * Full name of each student of the cohort by user id, from the participants list. The roster is
   * keyed by legajo, which enrollments often lack (email-only imports), so this is the primary source.
   * Empty when the list failed or the professor may not read it.
   */
  names: ReadonlyMap<string, string>;
  /**
   * Pool rows of the tracked base, read only when an attempt ran on a variant. Null when no
   * attempt needs it or the pool could not be read: the variant is then named by its id.
   */
  variantPool?: readonly ChallengeVariant[] | null;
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
    case 'PENDING_MANUAL':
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

/** The statuses of an attempt not yet delivered: `teacher-review` answers 404 for them. */
const NOT_DELIVERED = new Set(['PROVISIONING', 'STARTED']);

/** The reasons an attempt can be closed without the student delivering it. */
const CLOSED_WITHOUT_DELIVERY = new Set(['CANCELLED', 'EXPIRED', 'ABANDONED']);

/**
 * Whether the student delivered the attempt, so the professor has a view of it (`teacher-review`
 * answers 404 otherwise). A failed attempt closed by cancellation, expiry or abandonment is only
 * delivered when it carries a delivery date: `submittedAt` is null when it never was.
 * @param attempt the status of the attempt, why it was closed and when it was delivered
 * @returns false while the attempt has no delivery to open
 */
export function isDelivered(attempt: {
  status: string;
  closureReason?: string | null;
  submittedAt?: string | null;
}): boolean {
  if (NOT_DELIVERED.has(attempt.status)) return false;
  return !(
    attempt.status === 'FAILED' &&
    CLOSED_WITHOUT_DELIVERY.has(attempt.closureReason ?? '') &&
    attempt.submittedAt === null
  );
}

export function canAnnulAttempt(attempt: { status: string } | null): boolean {
  return (
    !!attempt &&
    ['PROVISIONING', 'STARTED', 'SUBMITTED', 'EVALUATING', 'PENDING_MANUAL'].includes(
      attempt.status,
    )
  );
}

/** Students that may own attempts in the cohort: every enrollment that was ever validated. */
export function trackingStudentIds(enrollments: EnrollmentResponse[], cohortId: string): string[] {
  return [
    ...new Set(
      enrollments
        .filter(item => item.courseCohortId === cohortId && item.status === 'VALIDATED')
        .map(item => item.studentId),
    ),
  ];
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
  // Legajo is nullable (email-only imports have no student number yet), so
  // null entries are skipped instead of collapsing into one `null` key.
  const roster = new Map<string, RosterStudent>();
  for (const student of snapshot.roster) {
    if (student.studentNumber) {
      roster.set(student.studentNumber, student);
    }
  }
  const rows: TrackingRow[] = [];
  const attempted = new Set<string>();
  const identity = (studentId: string): Omit<TrackingRow, 'id' | 'attempt'> => {
    const enrollment = students.get(studentId);
    const studentNumber = enrollment?.studentNumber ?? null;
    const student = studentNumber ? roster.get(studentNumber) : undefined;
    const rosterName = [student?.firstName, student?.lastName].filter(Boolean).join(' ').trim();
    const name = snapshot.names.get(studentId) ?? rosterName;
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
    rows.push({
      id: attempt.attemptId,
      ...identity(attempt.studentId),
      attempt,
    });
  }
  for (const [studentId, enrollment] of students) {
    if (attempted.has(studentId)) continue;
    if (enrollment.active && enrollment.status === 'VALIDATED') {
      rows.push({
        id: 'student-' + studentId,
        ...identity(studentId),
        attempt: null,
      });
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
  const timestamp = (item: TrackingRow): string =>
    item.attempt?.startedAt ?? item.attempt?.submittedAt ?? item.attempt?.completedAt ?? '';
  const preparing = (item: TrackingRow): boolean =>
    item.attempt?.status === 'PROVISIONING' && !item.attempt.startedAt;
  // Motor numbers attempts in order, so the number wins over timestamps when both carry one.
  // An undated provisioning attempt only counts as the newest when numbers cannot tell.
  const newer = (row: TrackingRow, previous: TrackingRow): boolean => {
    const number = row.attempt?.attemptNumber ?? null;
    const previousNumber = previous.attempt?.attemptNumber ?? null;
    if (number !== null && previousNumber !== null && number !== previousNumber) {
      return number > previousNumber;
    }
    if (preparing(row) !== preparing(previous)) return preparing(row);
    return timestamp(row) > timestamp(previous);
  };
  for (const row of rows) {
    const previous = latest.get(row.studentId);
    if (!previous || newer(row, previous)) latest.set(row.studentId, row);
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
    else if (['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL'].includes(row.attempt.status))
      result.pending++;
    else if (['COMPLETED', 'FAILED'].includes(row.attempt.status)) result.finished++;
    else result.other++;
  }
  return result;
}
