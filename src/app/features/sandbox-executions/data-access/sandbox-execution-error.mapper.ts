import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../core/models/problem-details.model';
import { SandboxExecutionError, SandboxExecutionFailure } from './sandbox-executions.port';

/** `code` of a 409 of the regrade, as the Sandbox names them in its OpenAPI. */
const CONFLICT_KIND_BY_CODE: Readonly<Record<string, SandboxExecutionFailure>> = {
  SANDBOX_EXECUTION_NOT_REGRADABLE: 'notRegradable',
  SANDBOX_IDEMPOTENCY_CONFLICT: 'idempotencyConflict',
};

const KIND_BY_STATUS: Readonly<Record<number, SandboxExecutionFailure>> = {
  0: 'network',
  403: 'forbidden',
  404: 'notFound',
  422: 'missingKey',
  429: 'queueFull',
};

interface FailureFacts {
  readonly status: number;
  readonly code: string | undefined;
  readonly retryAfterSeconds: number | null;
}

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

const asSeconds = (value: unknown): number | null => {
  const seconds = typeof value === 'string' ? Number(value) : value;
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds)
    : null;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const conflictKind = (code: string | undefined): SandboxExecutionFailure =>
  (code === undefined ? undefined : CONFLICT_KIND_BY_CODE[code]) ?? 'unknown';

/**
 * Reads the facts of a failure whether it arrives as the `ApiError` that `authInterceptor`
 * builds for a gateway problem, or as the raw `HttpErrorResponse` of a Sandbox answer.
 */
function factsOf(error: unknown): FailureFacts | undefined {
  if (error instanceof ApiError) {
    const problem = asRecord(error.problem);
    return {
      status: error.problem.status,
      code: asText(problem['code']),
      retryAfterSeconds: asSeconds(problem['retryAfterSeconds']),
    };
  }
  if (error instanceof HttpErrorResponse) {
    const body = asRecord(error.error);
    return {
      status: error.status,
      code: asText(body['code']),
      retryAfterSeconds:
        asSeconds(error.headers.get('Retry-After')) ?? asSeconds(body['retryAfterSeconds']),
    };
  }
  return undefined;
}

/**
 * Turns whatever a Sandbox call threw into the {@link SandboxExecutionError} the page has a message
 * for. It tells the two 409 of the regrade apart by their `code`, never by their message, and does
 * not guess a 409 it does not know.
 *
 * @param error what the HTTP call raised
 * @returns the classified error; an error that already is one comes back untouched
 */
export function toSandboxExecutionError(error: unknown): SandboxExecutionError {
  if (error instanceof SandboxExecutionError) return error;

  const facts = factsOf(error);
  if (!facts) return new SandboxExecutionError('unknown', null, { cause: error });

  const kind =
    facts.status === 409 ? conflictKind(facts.code) : (KIND_BY_STATUS[facts.status] ?? 'unknown');
  return new SandboxExecutionError(kind, kind === 'queueFull' ? facts.retryAfterSeconds : null, {
    cause: error,
  });
}
