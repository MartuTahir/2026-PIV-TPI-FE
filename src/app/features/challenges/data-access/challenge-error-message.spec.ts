import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  ApiError,
  ERROR_MESSAGES,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../core/models/problem-details.model';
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

/** A problem the interceptor resolved to a slug, so the closed catalog can answer for it. */
function apiErrorWithSlug(slug: ErrorTypeSlug, detail: string): ApiError {
  const problem: ProblemDetails = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Backend title',
    status: 404,
    detail,
    instance: '/api/engine-challenge/challenges/c1',
    requestId: 'request-1',
  };
  return new ApiError(problem, slug);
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

  it('answers with the agreed copy of the catalog for a covered slug (UUID-011)', () => {
    const error = apiErrorWithSlug('challenge-not-found', 'Challenge c1 does not exist');

    expect(challengeErrorMessage(error, 'fallback')).toBe(ERROR_MESSAGES['challenge-not-found']);
  });

  it('lets a field validation detail through: it names the offending field (UUID-011)', () => {
    const error = apiErrorWithSlug('validation', 'El campo title es obligatorio');

    expect(challengeErrorMessage(error, 'fallback')).toBe('El campo title es obligatorio');
  });

  it('never renders the message of a raw response body (UUID-011)', () => {
    const raw = new HttpErrorResponse({
      status: 500,
      error: { detail: 'Error al archivar desafío en el servidor.' },
    });
    const rawMessage = new HttpErrorResponse({
      status: 409,
      error: { message: 'El intento ya se entregó' },
    });

    expect(challengeErrorMessage(raw, 'fallback')).toBe('fallback');
    expect(challengeErrorMessage(rawMessage, 'fallback')).toBe('fallback');
  });
});
