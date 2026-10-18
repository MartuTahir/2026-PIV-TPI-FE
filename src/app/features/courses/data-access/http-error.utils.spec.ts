import { HttpErrorResponse } from '@angular/common/http';

import { nameConflict } from './http-error.testing';
import { errorDetail, errorStatus, nameConflictOf } from './http-error.utils';

describe('http error utils', () => {
  it('reads the taken name from the type slug of the problem', () => {
    expect(nameConflictOf(nameConflict('course-base-name-taken'))).toBe('COURSE_BASE_NAME_TAKEN');
    expect(nameConflictOf(nameConflict('course-base-short-name-taken'))).toBe(
      'COURSE_BASE_SHORT_NAME_TAKEN',
    );
    expect(nameConflictOf(nameConflict('course-cohort-name-taken'))).toBe(
      'COURSE_COHORT_NAME_TAKEN',
    );
  });

  it('reads the taken name from code when there is no specific type', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { status: 409, code: 'COURSE_COHORT_NAME_TAKEN', message: 'Whatever' },
    });

    expect(nameConflictOf(error)).toBe('COURSE_COHORT_NAME_TAKEN');
  });

  it('ignores the wording of the detail', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { message: 'An active Course Base with this name already exists in the institution' },
    });

    expect(nameConflictOf(error)).toBeNull();
    expect(nameConflictOf(nameConflict('conflict'))).toBeNull();
  });

  it('reads status and detail from a problem or a raw response', () => {
    const problem = nameConflict('course-cohort-name-taken');
    const raw = new HttpErrorResponse({ status: 400, error: { message: 'Bad dates' } });

    expect(errorStatus(problem)).toBe(409);
    expect(errorDetail(problem, 'fallback')).toBe('Any wording the backend chooses');
    expect(errorStatus(raw)).toBe(400);
    expect(errorDetail(raw, 'fallback')).toBe('Bad dates');
    expect(errorDetail(new Error('network'), 'fallback')).toBe('fallback');
  });
});
