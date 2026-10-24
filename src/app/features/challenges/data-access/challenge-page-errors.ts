import { HttpErrorResponse } from '@angular/common/http';

import {
  ApiError,
  problemSlug,
  toProblemDetails,
} from '../../../core/models/problem-details.model';

import { challengeErrorStatus } from './challenge-error-message';

/** Only dictionary keys reach the page; server messages and details never do. */
export function challengeMutationErrorKey(error: unknown, fallback: string): string {
  const status = challengeErrorStatus(error);
  if (status === 401) return 'challengeForm.errors.sessionExpired';
  if (status === 403) return 'challengeForm.errors.forbidden';
  if (status === 409 && fallback !== 'challengeForm.errors.create') {
    return 'challengeForm.errors.conflict';
  }
  return fallback;
}

/** Distinguishes a refused search from a temporary load failure in either HTTP error shape. */
export function challengeLoadErrorKey(error: unknown, namespace: string): string {
  const status = challengeErrorStatus(error);
  let reason = 'generic';
  if (status === 401) reason = 'sessionExpired';
  else if (status === 403) reason = 'forbidden';
  else if (status === 400 || status === 422) reason = 'invalidFilters';
  else if (status >= 500) reason = 'unavailable';
  else if (error instanceof HttpErrorResponse && status === 0) reason = 'network';
  return `${namespace}.errors.${reason}`;
}

/** Publication refusals name the missing content only when the response confirms that cause. */
export function challengePublicationErrorKey(error: unknown): string {
  const slug =
    error instanceof ApiError
      ? error.slug
      : error instanceof HttpErrorResponse
        ? problemSlug(toProblemDetails(error.error))
        : null;
  if (
    slug === 'incomplete-challenge' ||
    slug === 'practical-content-not-ready' ||
    slug === 'theoretical-content-not-ready'
  ) {
    return 'teacherCatalog.publication.incomplete';
  }
  const status = challengeErrorStatus(error);
  if (status === 401) return 'challengeForm.errors.sessionExpired';
  if (status === 403) {
    return error instanceof HttpErrorResponse && error.error === 'Invalid CORS request'
      ? 'teacherCatalog.publication.unavailable'
      : 'teacherCatalog.publication.forbidden';
  }
  if (status === 409 || slug === 'invalid-state-transition' || slug === 'invalid-transition') {
    return 'teacherCatalog.publication.invalidState';
  }
  if (status === 0 || status >= 500) return 'teacherCatalog.publication.unavailable';
  return 'challengeForm.errors.publish';
}
