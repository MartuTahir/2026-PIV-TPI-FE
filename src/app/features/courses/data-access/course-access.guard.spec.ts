import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { afterEach, describe, expect, it } from 'vitest';

import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { COURSE_LAST_ACCESS_KEY } from './course-access.util';
import { toLastCourse } from './course-access.guard';

function run(roles: Role[]): boolean | string {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TokenStoreService, useValue: { roles: () => roles } },
    ],
  });
  const result = TestBed.runInInjectionContext(() =>
    toLastCourse('market', 'inventory')({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  return result instanceof UrlTree ? result.toString() : (result as boolean);
}

describe('toLastCourse', () => {
  afterEach(() => localStorage.removeItem(COURSE_LAST_ACCESS_KEY));

  it('sends a student to the section of the course opened last', () => {
    localStorage.setItem(COURSE_LAST_ACCESS_KEY, JSON.stringify({ old: 1, last: 5 }));
    expect(run(['STUDENT'])).toBe('/courses/last/market/inventory');
  });

  it('sends a student who opened no course to their courses', () => {
    expect(run(['STUDENT'])).toBe('/courses');
  });

  it('lets every other role through to the global page', () => {
    localStorage.setItem(COURSE_LAST_ACCESS_KEY, JSON.stringify({ last: 5 }));
    expect(run(['PROFESSOR'])).toBe(true);
  });
});
