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
    // The auth interceptor rethrows an `ApiError` without the headers, so the body copy in
    // `params.retryAfterSeconds` is the one that usually arrives.
    const retryAfterSeconds =
      secondsOf(http?.headers.get('Retry-After')) ??
      secondsOf(asRecord(problem['params'])['retryAfterSeconds']) ??
      secondsOf(problem['retryAfterSeconds']);
    return { kind: 'rateLimited', ...(retryAfterSeconds !== undefined && { retryAfterSeconds }) };
  }
  return { kind: 'unavailable' };
}
