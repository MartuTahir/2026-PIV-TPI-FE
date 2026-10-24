import { HttpErrorResponse } from '@angular/common/http';

import { I18nParams, I18nPort } from '../../../core/i18n';
import {
  ApiError,
  errorCodeMessageKey,
  hasAgreedMessage,
} from '../../../core/models/problem-details.model';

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

/** Stable `code` of the error contract, or `null` when the body has none. */
export function errorCode(error: unknown): string | null {
  const code = bodyOf(error)?.['code'];
  return typeof code === 'string' ? code : null;
}

/**
 * Detail sent by the backend, or the fallback. Only for matching services that do not send a
 * specific `code` yet: never show it, it can carry technical ids.
 */
export function errorDetail(error: unknown, fallback: string): string {
  const body = bodyOf(error);
  const detail = body?.['detail'] ?? body?.['message'];
  return typeof detail === 'string' && detail.trim() ? detail : fallback;
}

/** Scalar `params` the backend sent with its `code`, ready to interpolate. */
function paramsOf(body: Record<string, unknown> | null): I18nParams {
  const params = body?.['params'];
  if (typeof params !== 'object' || params === null) return {};
  return Object.fromEntries(
    Object.entries(params).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === 'string' || typeof entry[1] === 'number',
    ),
  );
}

/**
 * Text of the backend `code` in the shared dictionary (`errors.byCode.<CODE>`, with its params),
 * or `null` when it has none. Lets a screen prefer the specific reason over its status texts.
 */
export function courseCodeMessage(error: unknown, i18n: I18nPort): string | null {
  const code = errorCode(error);
  const key = code ? errorCodeMessageKey(code) : '';
  return key && i18n.has(key) ? i18n.t(key, paramsOf(bodyOf(error))) : null;
}

/**
 * Message safe to show the user: the translation of the course service `code`, the agreed text
 * of the error type, or the fallback. Never the backend `detail`/`message` nor `Error.message`,
 * which can carry URLs and technical ids.
 */
export function userErrorMessage(error: unknown, i18n: I18nPort, fallback: string): string {
  return (
    courseCodeMessage(error, i18n) ??
    (error instanceof ApiError && hasAgreedMessage(error.slug) ? error.message : fallback)
  );
}

/**
 * Error message safe and specific to show when publishing content in a section.
 * When the backend rejects the file type (status 400 with "Allowed types..."),
 * returns the clear file type error rather than a generic invalid resource message.
 */
export function contentErrorMessage(error: unknown, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  const status = errorStatus(error);
  if (status === 403) return i18n.t('courses.sectionSettings.errors.contentForbidden');
  if (status === 400) {
    const detail = errorDetail(error, '');
    if (/allowed types|content.?type/i.test(detail)) {
      return i18n.t('courses.content.errors.fileType');
    }
    return i18n.t('courses.sectionSettings.errors.contentInvalid');
  }
  return userErrorMessage(error, i18n, i18n.t('courses.sectionSettings.errors.contentGeneric'));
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
