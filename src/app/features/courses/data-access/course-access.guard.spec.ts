import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, isObservable, Observable, of, throwError } from 'rxjs';

import { afterEach, describe, expect, it } from 'vitest';

import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { CohortMembershipService } from './cohort-membership.service';
import { toLastCourse } from './course-access.guard';
import { COURSE_LAST_ACCESS_KEY, recordCourseAccess } from './course-access.util';

describe('toLastCourse', () => {
  afterEach(() => localStorage.removeItem(COURSE_LAST_ACCESS_KEY));

  const run = async (
    role: Role,
    route: Partial<ActivatedRouteSnapshot> = {},
    membership: Observable<unknown> = of({}),
  ) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: { roles: () => [role] } },
        { provide: CohortMembershipService, useValue: { getMembership: () => membership } },
      ],
    });
    const guarded = TestBed.runInInjectionContext(() =>
      toLastCourse('progress', 'attempts')(
        { queryParams: {}, fragment: null, ...route } as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
      ),
    ) as Observable<UrlTree> | UrlTree | boolean;
    const result = isObservable(guarded) ? await firstValueFrom(guarded) : guarded;
    return result === true ? true : String(result);
  };

  it('keeps the query and the fragment of the link on the way to the course', async () => {
    recordCourseAccess('c-1');

    expect(await run('STUDENT', { queryParams: { challengeId: 'ch-1' }, fragment: 'top' })).toBe(
      '/courses/c-1/progress/attempts?challengeId=ch-1#top',
    );
  });

  it('sends a student who opened no course to their courses', async () => {
    expect(await run('STUDENT', { queryParams: { challengeId: 'ch-1' } })).toBe('/courses');
  });

  it('sends a student to their courses when the last one is not theirs', async () => {
    recordCourseAccess('c-1');

    expect(
      await run(
        'STUDENT',
        {},
        throwError(() => new Error('403')),
      ),
    ).toBe('/courses');
  });

  it('leaves other roles on the global page', async () => {
    recordCourseAccess('c-1');

    expect(await run('PROFESSOR')).toBe(true);
  });
});
