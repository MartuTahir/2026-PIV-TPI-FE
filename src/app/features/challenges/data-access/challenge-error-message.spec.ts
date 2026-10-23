import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../core/models/problem-details.model';
import {
  challengeErrorMessage,
  challengeErrorReason,
  challengeErrorStatus,
} from './challenge-error-message';

/** Problem response as the auth interceptor hands it over, with optional extension members. */
function apiError(status: number, extensions: Record<string, unknown> = {}): ApiError {
  const problem = {
    type: 'https://tpi.utn.frc/errors/marketplace-publication-rejected',
    title: 'Marketplace publication rejected',
    status,
    detail: 'The request conflicts with the current resource state.',
    instance: '/api/engine-challenge/challenges/c1/sharing',
    requestId: 'request-1',
    ...extensions,
  };
  // Extension members ride along as they do on the wire; ProblemDetails only names the standard ones.
  return new ApiError(problem, null);
}

describe('challengeErrorStatus', () => {
  it('reads the status of a problem the interceptor turned into an ApiError', () => {
    expect(challengeErrorStatus(apiError(409))).toBe(409);
  });

  it('reads the status of a raw HttpErrorResponse', () => {
    expect(challengeErrorStatus(new HttpErrorResponse({ status: 503 }))).toBe(503);
  });

  it('answers 0 when there is no HTTP answer to read', () => {
    expect(challengeErrorStatus(new Error('timeout'))).toBe(0);
    expect(challengeErrorStatus(undefined)).toBe(0);
  });
});

describe('challengeErrorReason', () => {
  it('reads the reason member of an ApiError problem', () => {
    expect(challengeErrorReason(apiError(409, { reason: 'incomplete' }))).toBe('incomplete');
  });

  it('reads the reason member of a raw problem body', () => {
    const raw = new HttpErrorResponse({ status: 409, error: { reason: 'no_content' } });
    expect(challengeErrorReason(raw)).toBe('no_content');
  });

  it('answers null when the problem names no reason', () => {
    expect(challengeErrorReason(apiError(409))).toBeNull();
    expect(challengeErrorReason(apiError(409, { reason: '' }))).toBeNull();
    expect(challengeErrorReason(apiError(409, { reason: 42 }))).toBeNull();
    expect(
      challengeErrorReason(new HttpErrorResponse({ status: 409, error: 'Conflict' })),
    ).toBeNull();
    expect(challengeErrorReason(new Error('boom'))).toBeNull();
  });
});

describe('challengeErrorMessage', () => {
  it('hides the engine placeholder detail behind the fallback', () => {
    expect(challengeErrorMessage(apiError(409), 'fallback')).toBe('fallback');
  });

  it('shows the agreed message of a known error type', () => {
    const error = new ApiError(
      { ...apiError(503).problem, type: 'https://tpi.utn.frc/errors/service-unavailable' },
      'service-unavailable',
    );
    expect(challengeErrorMessage(error, 'fallback')).toBe(error.message);
  });

  it('never shows a raw backend detail', () => {
    const raw = new ApiError({ ...apiError(500).problem, detail: 'NPE at Foo.java:12' }, null);
    expect(challengeErrorMessage(raw, 'fallback')).toBe('fallback');
    expect(
      challengeErrorMessage(
        new HttpErrorResponse({ status: 500, error: { detail: 'Internal stack trace' } }),
        'fallback',
      ),
    ).toBe('fallback');
  });
});
