import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';
import { toSandboxExecutionError } from './sandbox-execution-error.mapper';

function http(
  status: number,
  body: unknown = null,
  headers: Record<string, string> = {},
): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, headers: new HttpHeaders(headers) });
}

function apiError(status: number, extra: Partial<ProblemDetails> = {}): ApiError {
  const problem: ProblemDetails = {
    type: 'https://errors.example/problem',
    title: 'Problem',
    status,
    detail: '',
    instance: '/x',
    requestId: 'req-1',
    ...extra,
  };
  return new ApiError(problem, null);
}

describe('toSandboxExecutionError', () => {
  it('maps a 403 to forbidden and a 404 to notFound', () => {
    expect(toSandboxExecutionError(http(403)).kind).toBe('forbidden');
    expect(toSandboxExecutionError(http(404)).kind).toBe('notFound');
  });

  it('maps a 422 to a missing idempotency key', () => {
    expect(toSandboxExecutionError(http(422)).kind).toBe('missingKey');
  });

  it('tells the two 409 apart by their business code', () => {
    const notRegradable = http(409, { code: 'SANDBOX_EXECUTION_NOT_REGRADABLE' });
    const conflict = http(409, { code: 'SANDBOX_IDEMPOTENCY_CONFLICT' });

    expect(toSandboxExecutionError(notRegradable).kind).toBe('notRegradable');
    expect(toSandboxExecutionError(conflict).kind).toBe('idempotencyConflict');
  });

  it('does not guess a 409 without a known code', () => {
    expect(toSandboxExecutionError(http(409)).kind).toBe('unknown');
    expect(toSandboxExecutionError(http(409, { code: 'OTHER' })).kind).toBe('unknown');
  });

  it('reads the time to wait of a 429 from the Retry-After header', () => {
    const failure = toSandboxExecutionError(http(429, null, { 'Retry-After': '30' }));

    expect(failure.kind).toBe('queueFull');
    expect(failure.retryAfterSeconds).toBe(30);
  });

  it('falls back to the retryAfterSeconds of the body, and to null when there is none', () => {
    expect(toSandboxExecutionError(http(429, { retryAfterSeconds: 12 })).retryAfterSeconds).toBe(
      12,
    );
    expect(toSandboxExecutionError(http(429)).retryAfterSeconds).toBeNull();
  });

  it('reads an ApiError built by the auth interceptor', () => {
    const failure = toSandboxExecutionError(
      apiError(429, { code: 'SANDBOX_QUEUE_FULL', retryAfterSeconds: 7 }),
    );

    expect(failure.kind).toBe('queueFull');
    expect(failure.retryAfterSeconds).toBe(7);
    expect(
      toSandboxExecutionError(apiError(409, { code: 'SANDBOX_EXECUTION_NOT_REGRADABLE' })).kind,
    ).toBe('notRegradable');
    expect(toSandboxExecutionError(apiError(404)).kind).toBe('notFound');
  });

  it('maps a request that got no answer to network', () => {
    expect(toSandboxExecutionError(http(0)).kind).toBe('network');
  });

  it('keeps an error it already knows', () => {
    const known = toSandboxExecutionError(http(403));

    expect(toSandboxExecutionError(known)).toBe(known);
  });

  it('maps anything else to unknown', () => {
    expect(toSandboxExecutionError(http(500)).kind).toBe('unknown');
    expect(toSandboxExecutionError(new Error('boom')).kind).toBe('unknown');
  });
});
