import { InvitationSummary } from './cohort-invitations.models';
import { CohortStatus } from './course-cohort.models';
import { EnrollmentStatus } from './enrollment.models';

/**
 * State of the data of a dashboard block, apart from the state of the HTTP request: the backend
 * answers 200 with `NO_DATA` (nothing to count yet) or `INSUFFICIENT_SAMPLE` (the sample is under
 * the minimum, so the averages are hidden) and sends `null` where it cannot calculate a value.
 */
export type DashboardDataStatus = 'OK' | 'NO_DATA' | 'INSUFFICIENT_SAMPLE';

/** Active enrollments of a cohort, counted by Courses. */
export interface CohortEnrollmentCounts {
  /** Pending, validated and rejected enrollments; withdrawals are not part of it. */
  total: number;
  /** Zero for the statuses without rows, so the keys are always the three enrollment statuses. */
  byStatus: Partial<Record<EnrollmentStatus, number>>;
  /** Enrollments that ended in a withdrawal, kept apart from `total`. */
  withdrawn: number;
}

/** Attendance totals of a cohort, with the same formulas as the attendance history. */
export interface CohortAttendanceTotals {
  /**
   * `NO_DATA` without classes; `INSUFFICIENT_SAMPLE` below the minimum (PAR-18) or when Courses
   * could not read that parameter. In both cases `averagePercent` is `null`.
   */
  status: DashboardDataStatus;
  classesGiven: number;
  /** Mean attendance of the roster, already a percent from 0 to 100; `null` unless `status` is `OK`. */
  averagePercent: number | null;
  /** Students that reached the absence threshold. */
  flaggedStudents: number;
}

/**
 * Counters of one cohort (`GET /course/course-cohorts/{id}/summary`), as the screen reads them once
 * the case interceptor turned the snake_case body into camelCase. Courses answers the DTO itself,
 * without the envelope Roadmap uses. `last_connection_buckets` is left out: it is always `null`.
 */
export interface CohortSummary {
  cohortId: string;
  cohortStatus: CohortStatus;
  /** `NO_DATA` when the cohort has no enrollments, withdrawals or invitations yet. */
  status: DashboardDataStatus;
  enrollments: CohortEnrollmentCounts;
  invitations: InvitationSummary;
  /** Active groups. */
  groups: number;
  /** Distinct people with an active assignment in the cohort, whatever their role (managers too). */
  professors: number;
  attendance: CohortAttendanceTotals;
  /** Moment Courses read the numbers (ISO-8601, UTC). */
  generatedAt: string;
}

/**
 * CSAT / NPS KPI data of a cohort from Backoffice (`GET /api/backoffice/reports/courses/{id}/kpis`).
 * When answers are below PAR-18 or the survey is still open, scores are hidden (null) and
 * `insufficientSample` or `availableAfterCourseClose` indicates why.
 */
export interface CohortSurveyKpi {
  courseId: string;
  distribution: Partial<Record<number, number>>;
  responses: number;
  abstentions: number | null;
  satisfiedPct: number | null;
  detractorPct: number | null;
  insufficientSample: boolean;
  availableAfterCourseClose: boolean;
  freshness?: unknown;
}

/**
 * Risk metrics of a cohort for the teacher dashboard view from Backoffice
 * (`GET /api/backoffice/reports/courses/{id}/teacher`).
 */
export interface CohortRiskSummary {
  courseId: string;
  riskDistribution?: Partial<Record<string, number>> | null;
  courseApprovalRate?: number | null;
  freshness?: unknown;
}
