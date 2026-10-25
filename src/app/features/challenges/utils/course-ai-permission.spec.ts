import { describe, expect, it } from 'vitest';

import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { courseAiPermission } from './course-ai-permission';

describe('courseAiPermission', () => {
  const dummyCohort = (id: string, aiEnabled?: boolean): CourseCohortDetail => ({
    id,
    courseBaseId: 'base-1',
    courseBaseName: 'Course 1',
    status: 'ACTIVE',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    aiEnabled,
  });

  it('1) returns "none" when no cohort id is requested', () => {
    expect(courseAiPermission(null, { loading: false, error: null, value: undefined })).toBe(
      'none',
    );
    expect(courseAiPermission(undefined, { loading: false, error: null, value: undefined })).toBe(
      'none',
    );
    expect(courseAiPermission('', { loading: false, error: null, value: undefined })).toBe('none');
    expect(courseAiPermission(null, { loading: true, error: null, value: undefined })).toBe('none');
  });

  it('2) returns "checking" when loading', () => {
    expect(courseAiPermission('cohort-1', { loading: true, error: null, value: undefined })).toBe(
      'checking',
    );
    expect(
      courseAiPermission('cohort-1', {
        loading: true,
        error: null,
        value: dummyCohort('cohort-1', true),
      }),
    ).toBe('checking');
  });

  it('3) returns "unknown" when there is an error', () => {
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: new Error('Network error'),
        value: undefined,
      }),
    ).toBe('unknown');
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: { status: 500 },
        value: dummyCohort('cohort-1', true),
      }),
    ).toBe('unknown');
  });

  it('4) returns "unknown" when value is missing or value.id does not match requestedId', () => {
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: undefined,
      }),
    ).toBe('unknown');
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: dummyCohort('cohort-2', true),
      }),
    ).toBe('unknown');
  });

  it('5) returns "unknown" when aiEnabled is not a boolean', () => {
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: dummyCohort('cohort-1', undefined),
      }),
    ).toBe('unknown');
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: { ...dummyCohort('cohort-1'), aiEnabled: null as unknown as boolean },
      }),
    ).toBe('unknown');
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: { ...dummyCohort('cohort-1'), aiEnabled: 'true' as unknown as boolean },
      }),
    ).toBe('unknown');
  });

  it('6) returns "allowed" when value matches and aiEnabled is true', () => {
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: dummyCohort('cohort-1', true),
      }),
    ).toBe('allowed');
  });

  it('7) returns "denied" when value matches and aiEnabled is false', () => {
    expect(
      courseAiPermission('cohort-1', {
        loading: false,
        error: null,
        value: dummyCohort('cohort-1', false),
      }),
    ).toBe('denied');
  });
});
