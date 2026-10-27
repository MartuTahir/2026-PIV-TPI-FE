import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../../core/i18n';
import { ApiError, errorCodeMessageKey } from '../../../../core/models/problem-details.model';

/**
 * Problem details returned by the practical-challenge API.
 */
export interface WriteHttpErrorDetails {
  readonly code?: string;
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly retryAfter: string | undefined;
}

/**
 * Shared HTTP error for the feature's fetch-based write operations.
 */
export class WriteHttpError extends Error {
  readonly code: string | undefined;
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly retryAfter: string | undefined;

  constructor(
    readonly status: number,
    message: string,
    details: WriteHttpErrorDetails = {
      type: undefined,
      title: undefined,
      detail: undefined,
      retryAfter: undefined,
    },
  ) {
    super(message);
    this.name = 'WriteHttpError';
    this.code = details.code;
    this.type = details.type;
    this.title = details.title;
    this.detail = details.detail;
    this.retryAfter = details.retryAfter;
  }
}

/**
 * Successful HTTP response that violates the JSON response contract.
 */
export class WriteHttpResponseError extends Error {
  constructor(
    readonly reason: 'empty-body' | 'invalid-json',
    readonly operation: string,
  ) {
    super(
      reason === 'empty-body'
        ? `${operation} returned an empty response body`
        : `${operation} returned an invalid JSON response`,
    );
    this.name = 'WriteHttpResponseError';
  }
}

/**
 * Normalizes a failed `HttpGenericService` call into the status and problem
 * details the feature's write errors carry. The request has already crossed the
 * `authInterceptor`, so a gateway ProblemDetails arrives as an {@link ApiError};
 * anything the interceptor did not claim (network failure, non-problem body)
 * arrives as an {@link HttpErrorResponse}. Any other rejection yields
 * `undefined`.
 * @param error rejection from an `HttpGenericService` call
 * @returns status and details, or undefined for a non-HTTP rejection
 */
export function writeHttpFailure(
  error: unknown,
): { status: number; details: WriteHttpErrorDetails } | undefined {
  if (error instanceof ApiError) {
    const problem = error.problem;
    return {
      status: problem.status,
      details: {
        code: 'code' in problem && typeof problem.code === 'string' ? problem.code : undefined,
        type: problem.type,
        title: problem.title,
        detail: problem.detail,
        retryAfter:
          problem.retryAfterSeconds !== undefined ? String(problem.retryAfterSeconds) : undefined,
      },
    };
  }

  if (error instanceof HttpErrorResponse) {
    const record = isRecord(error.error) ? error.error : undefined;
    const textDetail =
      typeof error.error === 'string' && error.error.trim() ? error.error.trim() : undefined;

    return {
      status: error.status,
      details: {
        code: stringProperty(record, 'code'),
        type: stringProperty(record, 'type'),
        title: stringProperty(record, 'title'),
        detail: textDetail ?? stringProperty(record, 'detail'),
        retryAfter: error.headers?.get('Retry-After') ?? undefined,
      },
    };
  }

  return undefined;
}

/**
 * Builds the feature write error from a failed request. A 2xx status with an
 * undecodable body is a protocol error, not a backend rejection; anything else
 * carries the HTTP status so callers can branch on 409/429/400.
 * @param error rejection from an `HttpGenericService` call
 * @param operation description of the request for diagnostics
 * @param create constructor of the feature's concrete write error
 * @returns the write error surfaced to callers
 */
export function toWriteHttpError<W extends WriteHttpError>(
  error: unknown,
  operation: string,
  create: (status: number, message: string, details?: WriteHttpErrorDetails) => W,
): W | WriteHttpResponseError {
  if (error instanceof WriteHttpResponseError) {
    return error;
  }
  if (error instanceof HttpErrorResponse && error.status >= 200 && error.status < 300) {
    return new WriteHttpResponseError('invalid-json', operation);
  }

  const failure = writeHttpFailure(error);
  if (!failure) {
    return create(0, `${operation} failed`);
  }

  return create(
    failure.status,
    failure.details.detail ??
      failure.details.title ??
      `${operation} failed (HTTP ${failure.status})`,
    failure.details,
  );
}

/**
 * Builds a localized, user-facing summary of an HTTP write failure.
 * @param i18n translation port, read in the active language
 * @param error caught error
 * @param action localized action that failed
 * @returns detailed message, or undefined for non-HTTP errors
 */
export function describeWriteHttpError(
  i18n: I18nPort,
  error: unknown,
  action: string,
): string | undefined {
  if (!(error instanceof WriteHttpError)) {
    return undefined;
  }

  const language_message = languageFailureKey(error.code ?? error.type);
  if (language_message) return i18n.t(language_message);

  const codeKey = error.code ? errorCodeMessageKey(error.code) : undefined;
  if (codeKey && i18n.has(codeKey)) return i18n.t(codeKey);

  // UUID-012: only status and the stable problem type shape the copy; the backend's
  // free-form title/detail never reach the user (they may arrive in another language).
  const problemType = error.type ? i18n.t('writeError.type', { type: error.type }) : '';
  const retry = error.retryAfter
    ? i18n.t('writeError.retryAfter', { value: error.retryAfter })
    : '';

  return (
    i18n.t('writeError.http', {
      action,
      status: error.status,
    }) +
    problemType +
    retry
  );
}

/** Stable backend codes and their legacy problem slugs share the same recovery copy. */
export function languageFailureKey(code: string | undefined): string | undefined {
  const key = code?.split('/').pop()?.toUpperCase().replaceAll('-', '_');
  if (
    key === 'PRACTICAL_LANGUAGE_UNSUPPORTED' ||
    key === 'LANGUAGE_UNSUPPORTED' ||
    key === 'UNSUPPORTED_LANGUAGE'
  )
    return 'practicalLanguages.unsupported';
  if (key === 'PRACTICAL_WORKSPACE_NOT_CONFIGURED' || key === 'WORKSPACE_NOT_CONFIGURED')
    return 'practicalLanguages.workspaceNotConfigured';
  return undefined;
}

/**
 * Builds a user-facing message for a successful response with a broken JSON
 * body contract.
 * @param i18n translation port, read in the active language
 * @param error caught error
 * @param action localized action that failed, as a verb phrase
 * @returns protocol-error message, or undefined for other errors
 */
export function describeWriteHttpResponseError(
  i18n: I18nPort,
  error: unknown,
  action: string,
): string | undefined {
  if (!(error instanceof WriteHttpResponseError)) {
    return undefined;
  }

  return i18n.t(error.reason === 'empty-body' ? 'writeError.emptyBody' : 'writeError.invalidBody', {
    action,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringProperty(
  record: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  const value = record?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const COMPOSITION_FAILURES: Readonly<Record<string, string>> = {
  TECHNOLOGY_SELECTION_UNRESOLVED: 'unresolved',
  TECHNOLOGY_SELECTION_INCONSISTENT: 'inconsistent',
  TECHNOLOGY_SELECTION_INVALID: 'invalid',
  TECHNOLOGY_UNKNOWN: 'unknown',
  COMPOSITION_CONFLICT: 'conflict',
  COMPOSITION_VERSION_UNSUPPORTED: 'versionUnsupported',
  COMPOSITION_VERSION_REQUIRED: 'versionRequired',
  EXECUTION_FUNCTION_REQUIRED: 'functionRequired',
  EXECUTION_FUNCTION_NOT_APPLICABLE: 'functionNotApplicable',
};

/**
 * Dictionary key explaining why the backend refused a technology composition, by its stable code or
 * problem slug; undefined for any other failure. The backend text is never shown.
 * @param code `code` or `type` of the failed request
 * @returns the key under `technologySelector.failure`
 */
export function compositionFailureKey(code: string | undefined): string | undefined {
  const slug =
    COMPOSITION_FAILURES[code?.split('/').pop()?.toUpperCase().replaceAll('-', '_') ?? ''];
  return slug ? `technologySelector.failure.${slug}` : undefined;
}
