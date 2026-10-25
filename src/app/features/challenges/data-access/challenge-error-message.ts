import { HttpContext, HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ApiError,
  GENERIC_ERROR_MESSAGE,
  httpStatusOf,
} from '../../../core/models/problem-details.model';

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

/**
 * Message to show inline for a failed challenge request (UUID-011).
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
  return fallback;
}

/**
 * Message to show in place when a listing could not be loaded.
 *
 * Unlike {@link challengeErrorMessage}, the text of the dictionaries wins even when it stands in
 * for a backend text that was left out: a refused request, a service that is down and a connection
 * that dropped each say more than the one line a listing has for every failure. The page's own text
 * is used only when the failure resolves to the generic fallback, which adds nothing to it.
 * @param i18n the translation port, to recognize the generic fallback in the active language
 * @param error the failure, as the caller received it
 * @param fallback the text of the page itself
 * @returns the text to render next to the retry action
 */
export function listingErrorMessage(i18n: I18nPort, error: unknown, fallback: string): string {
  if (!(error instanceof ApiError) || !error.message) {
    return fallback;
  }
  // GENERIC_ERROR_MESSAGE covers the window where the dictionary has not loaded yet.
  const saysNothing = new Set([GENERIC_ERROR_MESSAGE, i18n.t('errors.unexpected')]);
  return saysNothing.has(error.message) || isGenericProblemDetail(error.message)
    ? fallback
    : error.message;
}

/**
 * HTTP status of a failed challenge request, or `0` when there is none.
 *
 * Problem responses reach the caller as `ApiError` (the interceptor replaces the
 * `HttpErrorResponse`), so checking only `HttpErrorResponse` misses every engine refusal.
 */
export function challengeErrorStatus(error: unknown): number {
  return httpStatusOf(error) ?? 0;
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
