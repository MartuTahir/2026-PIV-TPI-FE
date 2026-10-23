import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  ApiError,
  ERROR_MESSAGES,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../core/models/problem-details.model';
import { errorSlug, userFacingErrorMessage } from './user-facing-error';

const UUID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

function problem(slug: string): ProblemDetails {
  return {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Problem',
    status: 400,
    detail: `User ${UUID} not found`,
    instance: `/api/users/${UUID}`,
    requestId: 'test-request',
  };
}

function apiError(slug: string | null): ApiError {
  return new ApiError(problem(slug ?? 'unexpected-error'), slug as ErrorTypeSlug | null);
}

const COPY = {
  bySlug: { 'user-not-found': 'Ese usuario ya no existe.' },
  fallback: 'No pudimos hacerlo. Probá de nuevo.',
};

describe('errorSlug', () => {
  it('reads the slug of an ApiError and of a direct HttpClient problem response', () => {
    expect(errorSlug(apiError('last-admin'))).toBe('last-admin');
    expect(errorSlug(new HttpErrorResponse({ status: 400, error: problem('validation') }))).toBe(
      'validation',
    );
  });

  it('has no slug for failures without a problem body', () => {
    expect(errorSlug(new HttpErrorResponse({ status: 0, error: null }))).toBeNull();
    expect(errorSlug(new Error('boom'))).toBeNull();
    expect(errorSlug(apiError(null))).toBeNull();
  });
});

describe('userFacingErrorMessage', () => {
  it("prefers the screen's own text for the type", () => {
    expect(userFacingErrorMessage(apiError('user-not-found'), COPY)).toBe(
      'Ese usuario ya no existe.',
    );
  });

  it('uses the agreed platform message for a known type the screen does not override', () => {
    expect(userFacingErrorMessage(apiError('access-denied'), COPY)).toBe(
      ERROR_MESSAGES['access-denied'],
    );
    expect(
      userFacingErrorMessage(
        new HttpErrorResponse({ status: 403, error: problem('access-denied') }),
        COPY,
      ),
    ).toBe(ERROR_MESSAGES['access-denied']);
  });

  it('falls back for unknown types and failures without a type, never echoing the backend text', () => {
    for (const error of [
      apiError(null),
      apiError('some-new-type'),
      new HttpErrorResponse({ status: 500, error: problem('unexpected-error') }),
      new HttpErrorResponse({ status: 0, error: null }),
      new Error(`User ${UUID} not found`),
    ]) {
      const message = userFacingErrorMessage(error, COPY);
      expect(message).toBe(COPY.fallback);
      expect(message).not.toContain(UUID);
    }
  });

  it('ignores prototype keys as screen texts', () => {
    expect(userFacingErrorMessage(apiError('toString'), COPY)).toBe(COPY.fallback);
  });
});
