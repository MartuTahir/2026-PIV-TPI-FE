import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import { afterEach, describe, expect, it } from 'vitest';

import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { toLastCourse } from './course-access.guard';
import { COURSE_LAST_ACCESS_KEY, recordCourseAccess } from './course-access.util';

describe('toLastCourse', () => {
  afterEach(() => localStorage.removeItem(COURSE_LAST_ACCESS_KEY));

  const run = (role: Role, route: Partial<ActivatedRouteSnapshot> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: { roles: () => [role] } },
      ],
    });
    const result = TestBed.runInInjectionContext(() =>
      toLastCourse('progress', 'attempts')(
        { queryParams: {}, fragment: null, ...route } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ),
    ) as UrlTree | boolean;
    return result === true ? true : result.toString();
  };

  it('keeps the query and the fragment of the link on the way to the course', () => {
    recordCourseAccess('c-1');

    expect(run('STUDENT', { queryParams: { challengeId: 'ch-1' }, fragment: 'top' })).toBe(
      '/courses/c-1/progress/attempts?challengeId=ch-1#top',
    );
  });

  it('sends a student who opened no course to their courses', () => {
    expect(run('STUDENT', { queryParams: { challengeId: 'ch-1' } })).toBe('/courses');
  });

  it('leaves other roles on the global page', () => {
    recordCourseAccess('c-1');

    expect(run('PROFESSOR')).toBe(true);
  });
});
