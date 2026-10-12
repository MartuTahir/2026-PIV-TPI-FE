import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { problemMessage, readConsumptionProblem } from './consumption-problem';

function httpError(status: number, error: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('readConsumptionProblem', () => {
  it('reads the extensions of the problem+json body', () => {
    const problem = readConsumptionProblem(
      httpError(422, { status: 422, error: 'invalid_parameter', parameter: 'to', detail: 'x' }),
    );
    expect(problem).toEqual(
      expect.objectContaining({ status: 422, error: 'invalid_parameter', parameter: 'to' }),
    );
  });

  it('reads retryAfter, already converted from retry_after', () => {
    expect(readConsumptionProblem(httpError(503, { retryAfter: 30 })).retryAfter).toBe(30);
  });

  it('falls back to the HTTP status when the body has none', () => {
    expect(readConsumptionProblem(httpError(401)).status).toBe(401);
  });

  it('ignores anything that is not an HTTP error', () => {
    expect(readConsumptionProblem(new Error('boom'))).toEqual({});
  });
});

describe('problemMessage', () => {
  it('maps a 422 on the dates to the range message', () => {
    expect(problemMessage({ status: 422, parameter: 'to' }).key).toBe(
      'adminAiConsumption.errors.invalidRange',
    );
    expect(problemMessage({ status: 422, parameter: 'from' }).key).toBe(
      'adminAiConsumption.errors.invalidRange',
    );
  });

  it('maps a 422 on another parameter to the filter message', () => {
    expect(problemMessage({ status: 422, parameter: 'granularity' }).key).toBe(
      'adminAiConsumption.errors.invalidParameter',
    );
  });

  it('tells how long to wait on a 503 with retryAfter', () => {
    expect(problemMessage({ status: 503, retryAfter: 30 })).toEqual({
      key: 'adminAiConsumption.errors.unavailableRetryAfter',
      params: { seconds: 30 },
    });
    expect(problemMessage({ status: 503 }).key).toBe('adminAiConsumption.errors.unavailable');
  });

  it('maps session, permission and network errors', () => {
    expect(problemMessage({ status: 401 }).key).toBe('adminAiConsumption.errors.unauthorized');
    expect(problemMessage({ status: 403 }).key).toBe('adminAiConsumption.errors.forbidden');
    expect(problemMessage({ status: 0 }).key).toBe('adminAiConsumption.errors.network');
  });

  it('falls back to a generic message', () => {
    expect(problemMessage({ status: 500 }).key).toBe('adminAiConsumption.errors.generic');
    expect(problemMessage({}).key).toBe('adminAiConsumption.errors.generic');
  });
});
