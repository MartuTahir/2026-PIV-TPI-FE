import { HttpErrorResponse } from '@angular/common/http';

import { it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';

import {
  challengeLoadErrorKey,
  challengeMutationErrorKey,
  challengePublicationErrorKey,
} from './challenge-page-errors';

function problem(status: number, slug: string): ApiError {
  return new ApiError(
    { status, type: `/errors/${slug}`, detail: 'SQLException at /api/internal' } as ProblemDetails,
    slug as ApiError['slug'],
    'Raw backend detail that must never be displayed',
  );
}

describe('challenge page errors', () => {
  it('uses the operation fallback even when an ApiError carries raw validation text', () => {
    expect(
      challengeMutationErrorKey(problem(400, 'validation'), 'challengeForm.errors.create'),
    ).toBe('challengeForm.errors.create');
    expect(
      challengeMutationErrorKey(new Error('Internal failure'), 'teacherCatalog.saveError'),
    ).toBe('teacherCatalog.saveError');
  });

  it.each([
    [401, 'sessionExpired'],
    [403, 'forbidden'],
    [400, 'invalidFilters'],
    [422, 'invalidFilters'],
    [500, 'unavailable'],
    [502, 'unavailable'],
    [503, 'unavailable'],
    [504, 'unavailable'],
  ])('classifies load status %i for both error representations', (status, reason) => {
    for (const failure of [new HttpErrorResponse({ status }), problem(status, 'unknown')]) {
      expect(challengeLoadErrorKey(failure, 'teacherCatalog')).toBe(
        `teacherCatalog.errors.${reason}`,
      );
    }
  });

  it('distinguishes an offline response from an unknown failure', () => {
    expect(challengeLoadErrorKey(new HttpErrorResponse({ status: 0 }), 'challengeLibrary')).toBe(
      'challengeLibrary.errors.network',
    );
    expect(challengeLoadErrorKey(new Error('Unknown failure'), 'challengeLibrary')).toBe(
      'challengeLibrary.errors.generic',
    );
  });

  it('does not describe a creation refusal as an editing conflict', () => {
    expect(challengeMutationErrorKey(problem(409, 'conflict'), 'challengeForm.errors.create')).toBe(
      'challengeForm.errors.create',
    );
  });

  it('does not claim every publication conflict means missing content', () => {
    expect(challengePublicationErrorKey(new HttpErrorResponse({ status: 409 }))).toBe(
      'teacherCatalog.publication.invalidState',
    );
    expect(challengePublicationErrorKey(problem(409, 'incomplete-challenge'))).toBe(
      'teacherCatalog.publication.incomplete',
    );
    expect(
      challengePublicationErrorKey(
        new HttpErrorResponse({
          status: 409,
          error: { status: 409, type: '/errors/theoretical-content-not-ready' },
        }),
      ),
    ).toBe('teacherCatalog.publication.incomplete');
  });

  it.each([500, 502, 503, 504])('does not blame connectivity for publication status %i', status => {
    expect(challengePublicationErrorKey(problem(status, 'service-unavailable'))).toBe(
      'teacherCatalog.publication.unavailable',
    );
  });

  it('explains permission and session refusals without leaking their detail', () => {
    expect(challengePublicationErrorKey(problem(403, 'access-denied'))).toBe(
      'teacherCatalog.publication.forbidden',
    );
    expect(challengeMutationErrorKey(problem(401, 'not-authenticated'), 'fallback')).toBe(
      'challengeForm.errors.sessionExpired',
    );
  });
});
