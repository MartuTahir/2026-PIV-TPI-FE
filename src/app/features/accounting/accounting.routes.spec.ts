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

import { beforeEach, describe, expect, it } from 'vitest';

import {
  COURSE_INVENTORY_ROUTES,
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

describe('the old course inventory', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  const redirect = (view: string | undefined, queryParams: Record<string, string> = {}): string => {
    const route = {
      queryParams,
      fragment: 'top',
      paramMap: convertToParamMap(view ? { view } : {}),
      pathFromRoot: [{ params: {} }, { params: { cohortId: 'c-1' } }, { params: {} }],
    } as unknown as ActivatedRouteSnapshot;
    const guard = COURSE_INVENTORY_ROUTES[0].canActivate?.[0] as CanActivateFn;
    const result = TestBed.runInInjectionContext(() => guard(route, {} as RouterStateSnapshot));
    return (result as UrlTree).toString();
  };

  it('lands on the same view of the global page, naming the course and keeping the link', () => {
    expect(redirect(undefined)).toBe('/accounting?course=c-1#top');
    expect(redirect('inventory')).toBe('/accounting/inventory?course=c-1#top');
    expect(redirect('movements', { scope: 'auctions' })).toBe(
      '/accounting/movements?scope=auctions&course=c-1#top',
    );
  });
});
