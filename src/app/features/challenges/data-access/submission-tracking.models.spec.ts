import { describe, expect, it } from 'vitest';

import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import {
  TrackingAttempt,
  TrackingSnapshot,
  canAnnulAttempt,
  isDelivered,
  trackingRows,
  trackingState,
  trackingStudentIds,
  trackingSummary,
} from './submission-tracking.models';

const attempt = (overrides: Partial<TrackingAttempt> = {}): TrackingAttempt => ({
  attemptId: 'attempt-1',
  challengeId: 'challenge-1',
  courseId: 'cohort-1',
  studentId: 'student-1',
  attemptNumber: 1,
  status: 'STARTED',
  startedAt: '2026-10-03T10:00:00',
  submittedAt: null,
  completedAt: null,
  score: null,
  effectiveScore: null,
  verdict: null,
  closureReason: null,
  late: false,
  ...overrides,
});
const enrollment = (overrides: Partial<EnrollmentResponse> = {}): EnrollmentResponse => ({
  id: 'enrollment-1',
  courseCohortId: 'cohort-1',
  studentId: 'student-1',
  studentNumber: '40510',
  status: 'VALIDATED',
  enrollmentType: 'NORMAL',
  active: true,
  createdAt: '2026-10-01',
  ...overrides,
});
const snapshot = (overrides: Partial<TrackingSnapshot> = {}): TrackingSnapshot => ({
  context: { challengeId: 'challenge-1', cohortId: 'cohort-1' },
  challenge: {
    id: 'challenge-1',
    title: 'Test challenge',
    currentVersion: 1,
    type: 'PRACTICAL',
  },
  cohort: {
    id: 'cohort-1',
    courseBaseId: 'base',
    courseBaseName: 'Course',
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2026-12-01',
  },
  attempts: [attempt()],
  enrollments: [enrollment()],
  roster: [
    {
      studentNumber: '40510',
      firstName: 'Test',
      lastName: 'Student',
      institutionalEmail: '',
      status: 'ENROLLED',
    },
  ],
  rosterUnavailable: false,
  names: new Map(),
  ...overrides,
});

describe('submission tracking projection', () => {
  it('joins Motor student ids through enrollments and the official roster', () => {
    expect(trackingRows(snapshot())[0]).toMatchObject({
      studentId: 'student-1',
      name: 'Test Student',
      studentNumber: '40510',
      enrolled: true,
    });
  });
  it('names a student from the participants list when the enrollment has no legajo', () => {
    const rows = trackingRows(
      snapshot({
        enrollments: [enrollment({ studentNumber: undefined })],
        names: new Map([['student-1', 'Ana Perez']]),
      }),
    );
    expect(rows[0]).toMatchObject({ name: 'Ana Perez', studentNumber: null });
  });
  it('prefers the participants name over the roster one', () => {
    const rows = trackingRows(snapshot({ names: new Map([['student-1', 'Ana Perez']]) }));
    expect(rows[0].name).toBe('Ana Perez');
  });
  it('keeps real ids and null values when names or student numbers are missing', () => {
    const rows = trackingRows(
      snapshot({ enrollments: [enrollment({ studentNumber: undefined })] }),
    );
    expect(rows[0]).toMatchObject({ name: null, studentNumber: null });
    expect(rows[0].attempt?.score).toBeNull();
  });
  it('includes only active validated enrollments as not started', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [],
        enrollments: [
          enrollment(),
          enrollment({ studentId: 'pending', status: 'PENDING' }),
          enrollment({ studentId: 'inactive', active: false }),
          enrollment({ studentId: 'rejected', status: 'REJECTED' }),
          enrollment({ studentId: 'other', courseCohortId: 'cohort-2' }),
        ],
      }),
    );
    expect(rows).toHaveLength(1);
    expect(trackingSummary(rows).notStarted).toBe(1);
  });
  it('filters other cohorts and challenges even when ids match the enrollment', () => {
    const rows = trackingRows(
      snapshot({ attempts: [attempt({ courseId: 'other' }), attempt({ challengeId: 'other' })] }),
    );
    expect(rows[0].attempt).toBeNull();
  });
  it('preserves all attempts but counts each student once by latest timestamp', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [
          attempt({ attemptId: 'older', status: 'COMPLETED', score: 0, verdict: 'FAILED' }),
          attempt({
            attemptId: 'newer',
            startedAt: '2026-10-04T10:00:00',
            attemptNumber: null,
          }),
        ],
      }),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].attempt?.score).toBe(0);
    expect(trackingSummary(rows)).toMatchObject({ total: 1, solving: 1, finished: 0 });
  });
  it('counts a new provisioning attempt even before its timer has started', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [
          attempt({ attemptId: 'closed', status: 'COMPLETED' }),
          attempt({ attemptId: 'preparing', status: 'PROVISIONING', startedAt: null }),
        ],
      }),
    );
    expect(trackingSummary(rows)).toMatchObject({ total: 1, solving: 1, finished: 0 });
  });
  it('does not let a stale provisioning attempt hide a later numbered attempt', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [
          attempt({ attemptId: 'stuck', status: 'PROVISIONING', startedAt: null }),
          attempt({ attemptId: 'later', status: 'COMPLETED', attemptNumber: 2 }),
        ],
      }),
    );
    expect(trackingSummary(rows)).toMatchObject({ total: 1, solving: 0, finished: 1 });
  });
  it('orders attempts without a start time by their submission time', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [
          attempt({
            attemptId: 'first',
            status: 'COMPLETED',
            attemptNumber: null,
            startedAt: null,
            submittedAt: '2026-10-03T10:00:00',
          }),
          attempt({
            attemptId: 'second',
            status: 'SUBMITTED',
            attemptNumber: null,
            startedAt: null,
            submittedAt: '2026-10-04T10:00:00',
          }),
        ],
      }),
    );
    expect(trackingSummary(rows)).toMatchObject({ total: 1, pending: 1, finished: 0 });
  });
  it('treats an attempt awaiting a manual grade as pending', () => {
    const rows = trackingRows(snapshot({ attempts: [attempt({ status: 'PENDING_MANUAL' })] }));

    expect(trackingState(rows[0].attempt)).toBe('awaitingCorrection');
    expect(trackingSummary(rows)).toMatchObject({ total: 1, pending: 1 });
  });
  it('keeps attempts of former students without claiming they are actively enrolled', () => {
    const rows = trackingRows(snapshot({ enrollments: [] }));
    expect(rows[0].enrolled).toBe(false);
    expect(trackingSummary(rows).total).toBe(1);
  });
  it('uses the newest enrollment instead of an older validated one', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [],
        enrollments: [enrollment({ createdAt: '2026-10-04', active: false }), enrollment()],
      }),
    );
    expect(rows).toHaveLength(0);
  });
  it('reports pending correction separately and counts exceptional closures as finished', () => {
    const rows = trackingRows(
      snapshot({
        attempts: [
          attempt({ status: 'SUBMITTED' }),
          attempt({
            studentId: 'student-2',
            attemptId: 'cancelled',
            status: 'FAILED',
            closureReason: 'CANCELLED',
          }),
        ],
      }),
    );
    expect(trackingSummary(rows)).toEqual({
      total: 2,
      solving: 0,
      finished: 1,
      notStarted: 0,
      pending: 1,
      other: 0,
    });
  });
  it('queries every student that was ever validated in the cohort, once', () => {
    expect(
      trackingStudentIds(
        [
          enrollment(),
          enrollment({ id: 'older', createdAt: '2026-09-01' }),
          enrollment({ studentId: 'former', active: false }),
          enrollment({ studentId: 'pending', status: 'PENDING' }),
          enrollment({ studentId: 'other', courseCohortId: 'cohort-2' }),
        ],
        'cohort-1',
      ),
    ).toEqual(['student-1', 'former']);
  });
  it('uses verdict and closure reason rather than guessing from the numeric score', () => {
    expect(trackingState(attempt({ status: 'COMPLETED', score: 8.5, verdict: 'PASSED' }))).toBe(
      'passed',
    );
    expect(trackingState(attempt({ status: 'COMPLETED', score: 0, verdict: 'FAILED' }))).toBe(
      'notPassed',
    );
    expect(trackingState(attempt({ status: 'FAILED', closureReason: 'CANCELLED' }))).toBe(
      'cancelled',
    );
    expect(trackingState(attempt({ status: 'FAILED', closureReason: 'EXPIRED' }))).toBe('expired');
    expect(trackingState(attempt({ status: 'FAILED', closureReason: 'ABANDONED' }))).toBe(
      'abandoned',
    );
    expect(trackingState(attempt({ status: 'FUTURE_STATE' }))).toBe('unknown');
  });
  it('only permits annulment of the states the engine still considers open', () => {
    for (const status of ['PROVISIONING', 'STARTED', 'SUBMITTED', 'EVALUATING', 'PENDING_MANUAL']) {
      expect(canAnnulAttempt(attempt({ status }))).toBe(true);
    }
    for (const status of ['COMPLETED', 'FAILED', 'UNKNOWN']) {
      expect(canAnnulAttempt(attempt({ status }))).toBe(false);
    }
    expect(canAnnulAttempt(null)).toBe(false);
  });
});

describe('isDelivered', () => {
  it('is false while the student is still solving', () => {
    expect(isDelivered({ status: 'PROVISIONING' })).toBe(false);
    expect(isDelivered({ status: 'STARTED' })).toBe(false);
  });

  it('is true once delivered, whether it waits, was graded or failed', () => {
    for (const status of ['SUBMITTED', 'EVALUATING', 'PENDING_MANUAL', 'COMPLETED', 'FAILED']) {
      expect(
        isDelivered({ status, closureReason: null, submittedAt: '2026-11-01T10:00:00Z' }),
      ).toBe(true);
    }
  });

  it('is false for a failed attempt closed without ever being delivered', () => {
    for (const closureReason of ['CANCELLED', 'EXPIRED', 'ABANDONED']) {
      expect(isDelivered({ status: 'FAILED', closureReason, submittedAt: null })).toBe(false);
    }
  });

  it('is true for an expired attempt that was delivered, and when the date is unknown', () => {
    expect(
      isDelivered({
        status: 'FAILED',
        closureReason: 'EXPIRED',
        submittedAt: '2026-11-01T10:00:00Z',
      }),
    ).toBe(true);
    expect(isDelivered({ status: 'FAILED', closureReason: 'EXPIRED' })).toBe(true);
  });
});
