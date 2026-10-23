import { HttpErrorResponse } from '@angular/common/http';

import { ApiError, hasAgreedMessage } from '../../../core/models/problem-details.model';

/** Reasons the backend answers in `code` (and as the `type` slug) when a name is taken (409). */
export type NameConflict =
  'COURSE_BASE_NAME_TAKEN' | 'COURSE_BASE_SHORT_NAME_TAKEN' | 'COURSE_COHORT_NAME_TAKEN';

const NAME_CONFLICTS: readonly NameConflict[] = [
  'COURSE_BASE_NAME_TAKEN',
  'COURSE_BASE_SHORT_NAME_TAKEN',
  'COURSE_COHORT_NAME_TAKEN',
];

/**
 * Body of a failed request. The auth interceptor turns every `problem+json` answer into an
 * `ApiError`; anything else still arrives as the raw `HttpErrorResponse`.
 */
function bodyOf(error: unknown): Record<string, unknown> | null {
  const body: unknown =
    error instanceof ApiError
      ? error.problem
      : error instanceof HttpErrorResponse
        ? error.error
        : null;
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
}

/** HTTP status of a failed request, or 0 when unknown (network error). */
export function errorStatus(error: unknown): number {
  if (error instanceof HttpErrorResponse) return error.status;
  const status = bodyOf(error)?.['status'];
  return typeof status === 'number' ? status : 0;
}

/** Human readable detail sent by the backend, or the fallback. */
export function errorDetail(error: unknown, fallback: string): string {
  const body = bodyOf(error);
  const detail = body?.['detail'] ?? body?.['message'];
  return typeof detail === 'string' && detail.trim() ? detail : fallback;
}

/**
 * Message safe to show the user: the agreed text of the error type, or the fallback. Never the
 * backend `detail`/`message` nor `Error.message`, which can carry URLs and technical ids.
 */
export function userErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && hasAgreedMessage(error.slug) ? error.message : fallback;
}

/**
 * Which name the backend reported as taken. Reads the stable reason (the `type` slug or `code`),
 * never the detail text, so a change of wording on the backend does not break it.
 */
export function nameConflictOf(error: unknown): NameConflict | null {
  const body = bodyOf(error);
  const type = body?.['type'];
  const fromType =
    typeof type === 'string' ? type.split('/').pop()?.toUpperCase().replace(/-/g, '_') : undefined;
  const code = body?.['code'];
  return NAME_CONFLICTS.find(conflict => conflict === fromType || conflict === code) ?? null;
}
