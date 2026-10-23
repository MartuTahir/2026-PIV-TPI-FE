import { HttpContext, HttpErrorResponse } from '@angular/common/http';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../core/models/problem-details.model';

/** Fixed engine placeholders: they hide the real cause, so they never reach the user. */
const GENERIC_DETAILS = new Set([
  'The request is invalid.',
  'The request conflicts with the current resource state.',
  'You do not have permission for this operation.',
]);

/** Whether a problem detail is one of the fixed engine placeholders that hide the real cause. */
export function isGenericProblemDetail(detail: string): boolean {
  return GENERIC_DETAILS.has(detail);
}

/** Server detail carried by an error shape, when it adds information. */
function serverDetail(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return '';
  }
  const body = (error as { error?: unknown }).error;
  if (!body || typeof body !== 'object') {
    return '';
  }
  const record = body as Record<string, unknown>;
  const detail = record['detail'] ?? record['message'];
  return typeof detail === 'string' && !GENERIC_DETAILS.has(detail) ? detail : '';
}

/**
 * Detail to show inline for a failed challenge request.
 *
 * The HTTP interceptor replaces problem responses with `ApiError`, so its
 * slug-based message wins, unless it stands in for a backend text that was left
 * out (then the fallback is used); a raw response body is still read for failures
 * that never reached the interceptor.
 */
export function challengeErrorMessage(error: unknown, fallback: string): string {
  if (
    error instanceof ApiError &&
    !error.hidesServerDetail &&
    error.message &&
    !GENERIC_DETAILS.has(error.message)
  ) {
    return error.message;
  }
  return serverDetail(error) || fallback;
}

/**
 * HTTP status of a failed challenge request, or `0` when there is none.
 *
 * Problem responses reach the caller as `ApiError` (the interceptor replaces the
 * `HttpErrorResponse`), so checking only `HttpErrorResponse` misses every engine refusal.
 */
export function challengeErrorStatus(error: unknown): number {
  if (error instanceof ApiError) {
    return error.problem.status;
  }
  return error instanceof HttpErrorResponse ? error.status : 0;
}

/**
 * Stable `reason` member of an engine problem (e.g. a marketplace refusal), or `null`.
 * Never shown as is: callers map known values to their own copy.
 */
export function challengeErrorReason(error: unknown): string | null {
  let problem: unknown = null;
  if (error instanceof ApiError) {
    problem = error.problem;
  } else if (error instanceof HttpErrorResponse) {
    problem = error.error;
  }
  if (!problem || typeof problem !== 'object') {
    return null;
  }
  const reason = (problem as Record<string, unknown>)['reason'];
  return typeof reason === 'string' && reason !== '' ? reason : null;
}

/**
 * Request context for calls whose page shows the failure in place, such as the marketplace
 * sharing refusals on the catalog and the copy failures on the card: the global toast stays
 * quiet, so it neither repeats the engine's English detail nor fires on every copy retry.
 */
export function inlineErrors(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
