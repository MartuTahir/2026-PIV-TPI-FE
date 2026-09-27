import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../core/models/problem-details.model';

/**
 * Problem details returned by the practical-challenge API.
 */
export interface WriteHttpErrorDetails {
  readonly type: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly retryAfter: string | undefined;
}

/**
 * Shared HTTP error for the feature's fetch-based write operations.
 */
export class WriteHttpError extends Error {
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
 * @param error caught error
 * @param action localized action that failed
 * @returns detailed message, or undefined for non-HTTP errors
 */
export function describeWriteHttpError(error: unknown, action: string): string | undefined {
  if (!(error instanceof WriteHttpError)) {
    return undefined;
  }

  const explanation = [error.title, error.detail].filter(isNonEmpty).join(' — ');
  const fallback = `Error HTTP ${error.status}`;
  const problemType = error.type ? ` Tipo: ${error.type}.` : '';
  const retry = error.retryAfter ? ` Retry-After: ${error.retryAfter}.` : '';

  return `${action}: ${explanation || fallback} (HTTP ${error.status}).${problemType}${retry}`;
}

/**
 * Builds a user-facing message for a successful response with a broken JSON
 * body contract.
 * @param error caught error
 * @param action localized action that failed
 * @returns protocol-error message, or undefined for other errors
 */
export function describeWriteHttpResponseError(error: unknown, action: string): string | undefined {
  if (!(error instanceof WriteHttpResponseError)) {
    return undefined;
  }

  return error.reason === 'empty-body'
    ? `No se pudo ${action}: el servidor respondió sin el contenido esperado.`
    : `No se pudo ${action}: el servidor respondió con un contenido inválido.`;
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

function isNonEmpty(value: string | undefined): value is string {
  return value !== undefined && value.length > 0;
}
