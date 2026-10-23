import '@angular/compiler';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { toDryRunError, toRateLimitInfo } from './dry-run-error';

describe('toRateLimitInfo', () => {
  it('returnsNullWhenStatusIsNot429', () => {
    const error = new HttpErrorResponse({ status: 400 });
    expect(toRateLimitInfo(error)).toBeNull();
  });

  it('extractsRateLimitedCodeFromProblemCode', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '30' }),
      error: { code: 'DRY_RUN_RATE_LIMITED' },
    });
    expect(toRateLimitInfo(error)).toEqual({
      code: 'DRY_RUN_RATE_LIMITED',
      retryAfterSeconds: 30,
    });
  });

  it('extractsInProgressCodeFromProblemCode', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '15' }),
      error: { code: 'DRY_RUN_IN_PROGRESS' },
    });
    expect(toRateLimitInfo(error)).toEqual({
      code: 'DRY_RUN_IN_PROGRESS',
      retryAfterSeconds: 15,
    });
  });

  it('extractsInProgressCodeFromProblemType', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '20' }),
      error: { type: 'https://api.example.com/errors/sandbox-dry-run-in-progress' },
    });
    expect(toRateLimitInfo(error)).toEqual({
      code: 'DRY_RUN_IN_PROGRESS',
      retryAfterSeconds: 20,
    });
  });

  it('roundsUpDecimalSecondsAndEnforcesMinimumOfOne', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '2.4' }),
      error: { code: 'DRY_RUN_RATE_LIMITED' },
    });
    expect(toRateLimitInfo(error)).toEqual({
      code: 'DRY_RUN_RATE_LIMITED',
      retryAfterSeconds: 3,
    });

    const errorZero = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '0' }),
      error: { code: 'DRY_RUN_RATE_LIMITED' },
    });
    expect(toRateLimitInfo(errorZero)).toEqual({
      code: 'DRY_RUN_RATE_LIMITED',
      retryAfterSeconds: 1,
    });
  });

  it('extractsSecondsFromProblemParamsWhenHeadersAreStripped', () => {
    const problem: ProblemDetails & { params: Record<string, unknown> } = {
      type: 'https://errors.example/sandbox-dry-run-rate-limited',
      title: 'Rate limited',
      status: 429,
      detail: 'Hourly limit',
      instance: '/runs',
      requestId: 'req-1',
      code: 'DRY_RUN_RATE_LIMITED',
      params: { retryAfterSeconds: 45 },
    };
    const apiError = new ApiError(problem, null);
    expect(toRateLimitInfo(apiError)).toEqual({
      code: 'DRY_RUN_RATE_LIMITED',
      retryAfterSeconds: 45,
    });
  });

  it('fallsBackToOneSecondWhenNoRetryAfterIsPresent', () => {
    const error = new HttpErrorResponse({
      status: 429,
      error: { code: 'DRY_RUN_RATE_LIMITED' },
    });
    expect(toRateLimitInfo(error)).toEqual({
      code: 'DRY_RUN_RATE_LIMITED',
      retryAfterSeconds: 1,
    });
  });
});

describe('toDryRunError', () => {
  it('maps400ValidationErrors', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        detail: 'Invalid YAML',
        errors: [{ field: 'gradingConfig' }],
      },
    });
    expect(toDryRunError(error)).toEqual({
      kind: 'validation',
      field: 'gradingConfig',
      detail: 'Invalid YAML',
    });
  });

  it('maps401And403ToPermission', () => {
    expect(toDryRunError(new HttpErrorResponse({ status: 401 }))).toEqual({
      kind: 'permission',
    });
    expect(toDryRunError(new HttpErrorResponse({ status: 403 }))).toEqual({
      kind: 'permission',
    });
  });

  it('maps429ToRateLimited', () => {
    const error = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '50' }),
    });
    expect(toDryRunError(error)).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: 50,
    });
  });

  it('maps500OrNetworkToUnavailable', () => {
    expect(toDryRunError(new HttpErrorResponse({ status: 500 }))).toEqual({
      kind: 'unavailable',
    });
    expect(toDryRunError(new Error('Network disconnected'))).toEqual({
      kind: 'unavailable',
    });
  });
});
