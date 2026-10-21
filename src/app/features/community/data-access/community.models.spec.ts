import '@angular/compiler';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';
import { isCommunityReadOnlyError } from './community.models';

describe('isCommunityReadOnlyError helper', () => {
  it('returns false for null or undefined', () => {
    expect(isCommunityReadOnlyError(null)).toBe(false);
    expect(isCommunityReadOnlyError(undefined)).toBe(false);
  });

  it('returns false for primitive types', () => {
    expect(isCommunityReadOnlyError('error string')).toBe(false);
    expect(isCommunityReadOnlyError(409)).toBe(false);
    expect(isCommunityReadOnlyError(true)).toBe(false);
  });

  it('returns false for standard Error instance', () => {
    expect(isCommunityReadOnlyError(new Error('Network failure'))).toBe(false);
  });

  it('returns true for ApiError with slug community-read-only', () => {
    const problem: ProblemDetails = {
      type: 'https://api.example.com/errors/community-read-only',
      title: 'Community Archived',
      status: 409,
      detail: 'The community is in read-only mode',
      instance: '/api/community/cohorts/123',
      requestId: 'req-1',
    };
    const error = new ApiError(problem, 'community-read-only');

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns false for ApiError with different slug', () => {
    const problem: ProblemDetails = {
      type: 'https://api.example.com/errors/already-exists',
      title: 'Already Exists',
      status: 409,
      detail: 'Resource already exists',
      instance: '/api/community/cohorts/123',
      requestId: 'req-2',
    };
    const error = new ApiError(problem, 'conflict');

    expect(isCommunityReadOnlyError(error)).toBe(false);
  });

  it('returns true for HttpErrorResponse with status 409 and type ending with community-read-only', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: {
        type: 'https://example.com/problems/community-read-only',
        title: 'Conflict',
      },
    });

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns true for HttpErrorResponse with status 409 and error.slug community-read-only', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: {
        slug: 'community-read-only',
        detail: 'This community is archived',
      },
    });

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns false for HttpErrorResponse with status 409 but unrelated type or slug', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: {
        slug: 'slug-conflict',
        type: 'https://example.com/problems/other-conflict',
      },
    });

    expect(isCommunityReadOnlyError(error)).toBe(false);
  });

  it('returns false for HttpErrorResponse with non-409 status even if slug matches', () => {
    const error = new HttpErrorResponse({
      status: 403,
      error: {
        slug: 'community-read-only',
      },
    });

    expect(isCommunityReadOnlyError(error)).toBe(false);
  });

  it('returns true for plain object with status 409 and slug community-read-only', () => {
    const error = {
      status: 409,
      slug: 'community-read-only',
    };

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns true for plain object with status 409 and nested error.slug community-read-only', () => {
    const error = {
      status: 409,
      error: {
        slug: 'community-read-only',
      },
    };

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns true for plain object with status 409 and nested error.type ending in community-read-only', () => {
    const error = {
      status: 409,
      error: {
        type: 'urn:problem:community-read-only',
      },
    };

    expect(isCommunityReadOnlyError(error)).toBe(true);
  });

  it('returns false for empty plain object or object with missing status', () => {
    expect(isCommunityReadOnlyError({})).toBe(false);
    expect(isCommunityReadOnlyError({ slug: 'community-read-only' })).toBe(false);
    expect(isCommunityReadOnlyError({ status: 500, slug: 'community-read-only' })).toBe(false);
  });
});
