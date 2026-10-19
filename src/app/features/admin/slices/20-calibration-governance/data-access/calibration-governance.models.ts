import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../../core/models/problem-details.model';

/**
 * Wire types of the administrative calibration endpoints of llm-service
 * (`/api/llm/admin/audit-events`, `/admin/calibration-drafts`,
 * `/admin/calibration-verification-policy`). They keep the backend's snake_case: every request
 * skips the case converter.
 */

/** A zero-based page of a list. */
export interface AdminPage<T> {
  items: T[];
  page: number;
  size: number;
  total_elements: number;
}

/** `GET /admin/audit-events` items: identifiers, action, correlation and time, never content. */
export interface CalibrationAuditEvent {
  event_id: string;
  course_id?: string | null;
  challenge_id?: string | null;
  calibration_run_id?: string | null;
  actor_id?: string | null;
  actor_role?: string | null;
  action: string;
  reason_code?: string | null;
  request_id?: string | null;
  traceparent?: string | null;
  details?: Record<string, string> | null;
  occurred_at: string;
}

/** Filters of the audit list; the reason is what the admin declares to read it. */
export interface AuditQuery {
  reason: string;
  action?: string;
  from?: string;
  to?: string;
  page: number;
  size: number;
}

/** `GET /admin/calibration-drafts` items: minimized metadata of a calibration draft. */
export interface AdminCalibrationDraft {
  draft_id: string;
  course_id: string;
  challenge_id?: string | null;
  target_type: string;
  revision: number;
  state: string;
  created_at: string;
  updated_at: string;
}

/** `GET` and `PUT /admin/calibration-verification-policy`: periodic re-verification of a course. */
export interface VerificationPolicy {
  policy_id?: string | null;
  course_cohort_id: string;
  enabled: boolean;
  interval_seconds: number;
  next_due_at?: string | null;
  last_run_at?: string | null;
  updated_by_user_id?: string | null;
  updated_at: string;
}

/** Body of `PUT /admin/calibration-verification-policy`; disabling it needs a reason. */
export interface VerificationPolicyUpdate {
  course_cohort_id: string;
  enabled: boolean;
  interval_seconds: number;
  reason?: string;
}

/** Limits llm-service accepts for the verification interval, in seconds. */
export const MIN_INTERVAL_SECONDS = 60;
export const MAX_INTERVAL_SECONDS = 31_536_000;
/** A reason longer than this is rejected. */
export const MAX_REASON_LENGTH = 500;
/** A reason shorter than this does not justify reading audited data. */
export const MIN_REASON_LENGTH = 10;

/**
 * @param update the policy the admin wants
 * @returns the i18n key of what is wrong with it, or null when it can be saved
 */
export function policyProblem(update: VerificationPolicyUpdate): string | null {
  const interval = update.interval_seconds;
  if (
    !Number.isInteger(interval) ||
    interval < MIN_INTERVAL_SECONDS ||
    interval > MAX_INTERVAL_SECONDS
  ) {
    return 'admin.calibrationGovernance.policy.errors.interval';
  }
  const reason = update.reason?.trim() ?? '';
  if (!update.enabled && reason === '') {
    return 'admin.calibrationGovernance.policy.errors.reasonRequired';
  }
  if (reason.length > MAX_REASON_LENGTH) {
    return 'admin.calibrationGovernance.policy.errors.reasonTooLong';
  }
  return null;
}

/**
 * The auth interceptor turns every problem+json answer into an `ApiError`; anything else still
 * arrives as the raw `HttpErrorResponse`.
 *
 * @param failure a failed request
 * @returns its HTTP status, or 0 when there was no answer
 */
export function failureStatus(failure: unknown): number {
  if (failure instanceof HttpErrorResponse) {
    return failure.status;
  }
  if (failure instanceof ApiError) {
    return typeof failure.problem.status === 'number' ? failure.problem.status : 0;
  }
  return 0;
}
