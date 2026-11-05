import { HttpErrorResponse } from '@angular/common/http';

import { I18nParams, I18nPort } from '../i18n';
import {
  ApiError,
  ProblemDetails,
  errorCodeMessageKey,
  errorStatusMessageKey,
  fieldErrorMessageKey,
  hasAgreedMessage,
  problemSlug,
  resolveErrorMessage,
  translatedAgreedMessage,
} from '../models/problem-details.model';

/**
 * Body of a failed request. The auth interceptor turns every `problem+json` answer into an
 * `ApiError`; anything else still arrives as the raw `HttpErrorResponse`.
 */
export function errorBody(error: unknown): Record<string, unknown> | null {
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
  const status = errorBody(error)?.['status'];
  return typeof status === 'number' ? status : 0;
}

/** Stable `code` of the error contract, or `null` when the body has none. */
export function errorCode(error: unknown): string | null {
  const code = errorBody(error)?.['code'];
  return typeof code === 'string' ? code : null;
}

/**
 * Backend `detail` (or `message`) of a failed request, trimmed; `null` when it has none. It is
 * untranslated plain text: show it only as secondary context, never as HTML and never instead of
 * the localized message.
 */
export function errorDetail(error: unknown): string | null {
  const body = errorBody(error);
  for (const field of ['detail', 'message']) {
    const value = body?.[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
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
export function errorCodeMessage(error: unknown, i18n: I18nPort): string | null {
  const code = errorCode(error);
  const key = code ? errorCodeMessageKey(code) : '';
  return key && i18n.has(key) ? i18n.t(key, paramsOf(errorBody(error))) : null;
}

/**
 * The precise reason of a refusal, when the backend named it: the text of its `code`
 * (`errors.byCode.*`), or the sentences of the codes in its `errors[]`
 * (`errors.validation.byCode.*`). `null` when it named none, so the screen keeps its own text.
 */
export function specificErrorMessage(error: unknown, i18n: I18nPort): string | null {
  const byCode = errorCodeMessage(error, i18n);
  if (byCode) return byCode;
  const entries = errorBody(error)?.['errors'];
  const sentences = new Set<string>();
  for (const entry of Array.isArray(entries) ? (entries as unknown[]) : []) {
    const code =
      typeof entry === 'object' && entry !== null
        ? (entry as Record<string, unknown>)['code']
        : undefined;
    const key = typeof code === 'string' && code ? fieldErrorMessageKey(code) : '';
    if (key && i18n.has(key)) sentences.add(i18n.t(key));
  }
  return sentences.size > 0 ? [...sentences].join(' ') : null;
}

/**
 * Text of each field a validation failure rejected, keyed by the backend field name: the shared
 * text of its code (`errors.validation.byCode.*`), or `errors.validation.fieldInvalid` when the
 * code has none. Never the backend `message`, which is untranslated and may name DTO fields.
 * Empty when the error carries no `errors[]`.
 */
export function fieldErrorTexts(error: unknown, i18n: I18nPort): Record<string, string> {
  const entries = errorBody(error)?.['errors'];
  const texts: Record<string, string> = {};
  if (!Array.isArray(entries)) return texts;
  for (const entry of entries as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { field, code } = entry as Record<string, unknown>;
    if (typeof field !== 'string' || !field) continue;
    const key = typeof code === 'string' && code ? fieldErrorMessageKey(code) : '';
    texts[field] = key && i18n.has(key) ? i18n.t(key) : i18n.t('errors.validation.fieldInvalid');
  }
  return texts;
}

/**
 * Message safe to show the user: the text of the backend `code`, the agreed text of the error
 * type, or the screen's fallback. Never the backend `detail`/`message` nor `Error.message`,
 * which can carry URLs and technical ids.
 *
 * A screen with texts per status (for example a 409 that explains a refusal) checks
 * `errorCodeMessage` first and its status next, and calls this last: generic agreed types such as
 * `conflict` would otherwise replace its more specific text.
 *
 * `fallback` is optional: a screen with nothing better to say omits it and gets the agreed text of
 * the status (`errors.byStatus.*`, `5xx` for 500+) or `errors.unexpected`. An `ApiError` without a
 * fallback resolves like the interceptor does, so a field-validation answer keeps its own sentence.
 */
export function userErrorMessage(error: unknown, i18n: I18nPort, fallback?: string): string {
  if (fallback === undefined && error instanceof ApiError)
    return resolveErrorMessage(i18n, error.problem, error.slug) ?? error.message;

  const body = errorBody(error);
  const slug = body ? problemSlug(body as unknown as ProblemDetails) : null;
  const agreed =
    (error instanceof ApiError && hasAgreedMessage(error.slug) ? error.message : undefined) ??
    (slug ? translatedAgreedMessage(i18n, slug) : undefined);

  const statusKey = errorStatusMessageKey(errorStatus(error));
  return (
    errorCodeMessage(error, i18n) ??
    agreed ??
    fallback ??
    i18n.t(i18n.has(statusKey) ? statusKey : 'errors.unexpected')
  );
}
