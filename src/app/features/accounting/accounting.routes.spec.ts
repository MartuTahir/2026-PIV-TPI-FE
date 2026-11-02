import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  convertToParamMap,
  provideRouter,
  RouterStateSnapshot,
  UrlSegment,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, isObservable, Observable, of } from 'rxjs';

import { afterEach, describe, expect, it } from 'vitest';

import { Role } from '../../core/models/auth.model';
import { TokenStoreService } from '../../core/services/token-store.service';
import { CohortMembershipService } from '../courses/data-access/cohort-membership.service';
import {
  COURSE_LAST_ACCESS_KEY,
  recordCourseAccess,
} from '../courses/data-access/course-access.util';
import {
  ACCOUNTING_ROUTES,
  accountingViewMatcher,
  courseInventoryMatcher,
} from './accounting.routes';

const segments = (...paths: string[]): UrlSegment[] => paths.map(path => new UrlSegment(path, {}));

describe('accountingViewMatcher', () => {
  it('matches the wallet with no view', () => {
    expect(accountingViewMatcher([])).toEqual({ consumed: [] });
  });

  it.each(['movements', 'inventory'])('matches /%s and hands it over as the view', path => {
    const url = segments(path);

    expect(accountingViewMatcher(url)?.posParams?.['view'].path).toBe(path);
    expect(accountingViewMatcher(url)?.consumed).toEqual(url);
  });

  it('leaves any other path to the rest of the router', () => {
    expect(accountingViewMatcher(segments('wallet'))).toBeNull();
    expect(accountingViewMatcher(segments('inventory', 'extra'))).toBeNull();
  });
});

describe('courseInventoryMatcher', () => {
  it('matches the wallet with no view', () => {
    expect(courseInventoryMatcher([])).toEqual({ consumed: [] });
  });

  it('hands the equipment over as the inventory view', () => {
    const url = segments('equipment');

    expect(courseInventoryMatcher(url)?.posParams?.['view'].path).toBe('inventory');
    expect(courseInventoryMatcher(url)?.consumed).toEqual(url);
  });

  it('hands the movements over as they are', () => {
    expect(courseInventoryMatcher(segments('movements'))?.posParams?.['view'].path).toBe(
      'movements',
    );
  });

  it('leaves any other path to the rest of the router', () => {
    expect(courseInventoryMatcher(segments('inventory'))).toBeNull();
    expect(courseInventoryMatcher(segments('equipment', 'extra'))).toBeNull();
  });
});

describe('the /accounting redirect', () => {
  afterEach(() => localStorage.removeItem(COURSE_LAST_ACCESS_KEY));

  const redirect = async (
    role: Role,
    queryParams: Record<string, string>,
    view?: string,
    fragment: string | null = null,
  ) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: { roles: () => [role] } },
        { provide: CohortMembershipService, useValue: { getMembership: () => of({}) } },
      ],
    });
    const route = {
      queryParams,
      fragment,
      paramMap: convertToParamMap(view ? { view } : {}),
    } as unknown as ActivatedRouteSnapshot;
    const guard = ACCOUNTING_ROUTES[0].canActivate?.[0] as CanActivateFn;
    const guarded = TestBed.runInInjectionContext(() => guard(route, {} as RouterStateSnapshot)) as
      Observable<UrlTree> | UrlTree | boolean;
    const result = isObservable(guarded) ? await firstValueFrom(guarded) : guarded;
    return result === true ? true : String(result);
  };

  it('takes a student to the course the link names, without repeating it in the query', async () => {
    expect(await redirect('STUDENT', { course: 'c-1', scope: 'auctions' }, 'movements')).toBe(
      '/courses/c-1/inventory/movements?scope=auctions',
    );
  });

  it('keeps the fragment of a link that names its course', async () => {
    expect(await redirect('STUDENT', { course: 'c-1' }, undefined, 'movements')).toBe(
      '/courses/c-1/inventory#movements',
    );
  });

  it('takes a student without a named course to the last one, keeping the query', async () => {
    recordCourseAccess('c-9');

    expect(await redirect('STUDENT', { scope: 'auctions' }, 'movements')).toBe(
      '/courses/c-9/inventory/movements?scope=auctions',
    );
  });

  it.each(['PROFESSOR', 'GESTOR', 'ADMIN'] as const)(
    'keeps %s on the global hub, even with a named course',
    async role => {
      expect(await redirect(role, { course: 'c-1' })).toBe(true);
    },
  );
});
