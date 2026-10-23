import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../../../core/models/problem-details.model';

/**
 * What went wrong with a dry-run, as a code the UI translates.
 * - `validation`: the Sandbox rejected the request (`400`/`422`).
 * - `permission`: `401`/`403`.
 * - `rateLimited`: `429`, with the wait when the Sandbox sent it.
 * - `unavailable`: `5xx` or no network on the POST.
 * - `poll`: three status queries in a row failed.
 */
export type DryRunErrorKind = 'validation' | 'permission' | 'rateLimited' | 'unavailable' | 'poll';

/**
 * Error of a dry-run, projected on the state.
 */
export interface DryRunError {
  readonly kind: DryRunErrorKind;
  /** Field the problem names, as the Sandbox sends it. */
  readonly field?: string;
  /** Detail of the problem, shown as text. */
  readonly detail?: string;
  /** Seconds to wait, from `Retry-After`. */
  readonly retryAfterSeconds?: number;
}

/**
 * Domain codes returned by the Sandbox on 429 dry-run responses (HU-9.4-T2).
 */
export type DryRunRateLimitCode = 'DRY_RUN_RATE_LIMITED' | 'DRY_RUN_IN_PROGRESS';

/**
 * Recoverable rate-limit details extracted from a 429 response (HU-9.4-T3).
 */
export interface DryRunRateLimitInfo {
  readonly code: DryRunRateLimitCode;
  readonly retryAfterSeconds: number;
}

/**
 * Plain-object view of an unknown value.
 * @param value value to inspect
 * @returns the value as a record, or an empty record when it is not an object
 */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * Text of a value, or undefined when it is not a non-empty string.
 * @param value value to read
 * @returns the string or undefined
 */
function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * Seconds of a `Retry-After` value.
 * @param value header or property value
 * @returns the seconds, or undefined when it is not a number
 */
function secondsOf(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds : undefined;
}

/**
 * Extracts rate-limit cooldown details from a 429 response (HU-9.4-T3).
 * Identifies whether the limit is per-window (`DRY_RUN_RATE_LIMITED`) or because
 * a dry-run is currently running (`DRY_RUN_IN_PROGRESS`), and extracts the retry-after
 * duration rounded up and at least 1 second.
 * Pure.
 * @param error thrown value
 * @returns the rate limit info, or null when the error is not a 429
 */
export function toRateLimitInfo(error: unknown): DryRunRateLimitInfo | null {
  const http = error instanceof HttpErrorResponse ? error : null;
  const problem = error instanceof ApiError ? asRecord(error.problem) : asRecord(http?.error);
  const status = http?.status ?? (typeof problem['status'] === 'number' ? problem['status'] : 0);

  if (status !== 429) {
    return null;
  }

  const headerRetry = http?.headers?.get('Retry-After') ?? http?.headers?.get('retry-after');
  const params = asRecord(problem['params']);
  const rawSeconds =
    secondsOf(headerRetry) ??
    secondsOf(params['retryAfterSeconds']) ??
    secondsOf(params['retry_after']) ??
    secondsOf(problem['retryAfterSeconds']) ??
    secondsOf(problem['retry_after']);

  // As specified in HU-9.4-T2: retry-after is rounded up and minimum 1.
  const retryAfterSeconds = Math.max(1, Math.ceil(rawSeconds ?? 1));

  const codeValue = textOf(problem['code']);
  const typeValue = textOf(problem['type']) ?? '';

  const isInProgress =
    codeValue === 'DRY_RUN_IN_PROGRESS' ||
    typeValue.toLowerCase().includes('dry-run-in-progress') ||
    typeValue.toLowerCase().includes('dry_run_in_progress');

  const code: DryRunRateLimitCode = isInProgress ? 'DRY_RUN_IN_PROGRESS' : 'DRY_RUN_RATE_LIMITED';

  return { code, retryAfterSeconds };
}

/**
 * Classifies a failed POST. It reads both shapes the HTTP stack can throw: the `ApiError` that
 * the auth interceptor builds from a problem body, and the raw `HttpErrorResponse` (also the
 * one without a problem body, e.g. no network). Pure.
 * @param error thrown value
 * @returns the error to keep in the state
 */
export function toDryRunError(error: unknown): DryRunError {
  const http = error instanceof HttpErrorResponse ? error : null;
  const problem = error instanceof ApiError ? asRecord(error.problem) : asRecord(http?.error);
  const status = http?.status ?? (typeof problem['status'] === 'number' ? problem['status'] : 0);
  const detail = textOf(problem['detail']);

  if (status === 400 || status === 422) {
    const first = asRecord(Array.isArray(problem['errors']) ? problem['errors'][0] : undefined);
    const field = textOf(first['field']);
    return { kind: 'validation', ...(field && { field }), ...(detail && { detail }) };
  }
  if (status === 401 || status === 403) {
    return { kind: 'permission' };
  }
  if (status === 429) {
    const rateLimit = toRateLimitInfo(error);
    const retryAfterSeconds = rateLimit?.retryAfterSeconds;
    return { kind: 'rateLimited', ...(retryAfterSeconds !== undefined && { retryAfterSeconds }) };
  }
  return { kind: 'unavailable' };
}
