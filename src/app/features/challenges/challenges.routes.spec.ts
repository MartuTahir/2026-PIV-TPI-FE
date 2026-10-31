import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Route, convertToParamMap, provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { CHALLENGES_ROUTES } from './challenges.routes';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';

/** Every route, whichever group it sits in. */
const flat = (routes: readonly Route[]): Route[] =>
  routes.flatMap(route => [route, ...flat(route.children ?? [])]);
const ROUTES = flat(CHALLENGES_ROUTES);
const COHORT_ID = 'b1b54a05-dc8c-4d03-8d66-d7767b315a63';

const challengeBreadcrumbPath = (queryParams: Record<string, string>): string => {
  const group = CHALLENGES_ROUTES.find(route => route.path === '' && route.children);
  const path = group?.data?.['breadcrumbPath'] as (route: ActivatedRouteSnapshot) => string;
  return path({ queryParamMap: convertToParamMap(queryParams) } as ActivatedRouteSnapshot);
};

describe('CHALLENGES_ROUTES titles', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpanishI18n()],
    });
  });

  it('keeps the catalog root and detail paths unchanged', () => {
    const catalog = ROUTES.find(route => route.path === '' && route.pathMatch === 'full');
    const detail = ROUTES.find(route => route.path === ':challengeId');

    expect(catalog?.component).toBe(ChallengeListPageComponent);
    expect(detail?.component).toBe(ChallengeDetailPageComponent);
  });

  it('links the challenge breadcrumb to the course general page that opened it', () => {
    expect(
      challengeBreadcrumbPath({
        origin: 'course',
        courseCohortId: COHORT_ID,
        returnUrl: `/courses/${COHORT_ID}/general/sections/section-1`,
      }),
    ).toBe(`/courses/${COHORT_ID}/general`);
    expect(
      challengeBreadcrumbPath({
        origin: 'course',
        courseCohortId: COHORT_ID,
        returnUrl: `/o/tup/courses/${COHORT_ID}/general`,
      }),
    ).toBe(`/o/tup/courses/${COHORT_ID}/general`);
  });

  it('keeps the catalog breadcrumb when there is no trusted course origin', () => {
    expect(challengeBreadcrumbPath({})).toBe('/challenges');
    expect(
      challengeBreadcrumbPath({
        origin: 'course',
        courseCohortId: COHORT_ID,
        returnUrl: '/courses/another-course/general',
      }),
    ).toBe('/challenges');
    expect(
      challengeBreadcrumbPath({
        origin: 'course',
        courseCohortId: COHORT_ID,
        returnUrl: `https://example.com/courses/${COHORT_ID}/general`,
      }),
    ).toBe('/challenges');
  });

  it('offers no placeholder solve screen: students solve from the practical and theoretical flows', () => {
    expect(ROUTES.some(route => route.path === ':challengeId/submit')).toBe(false);
  });

  it('titles the catalog root with the localized catalog name', () => {
    const route = ROUTES.find(candidate => candidate.path === '' && candidate.pathMatch === 'full');

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Catálogo de desafíos');
  });

  it('titles the challenge detail with the localized edit name', () => {
    const route = ROUTES.find(candidate => candidate.path === ':challengeId');

    expect(typeof route?.title).toBe('function');
    const title = TestBed.runInInjectionContext(() => (route?.title as () => string)());
    expect(title).toBe('Edición de desafío');
  });

  it('gives every screen a breadcrumb title, its own or the one of the group it hangs from', () => {
    const untitled = (routes: readonly Route[], inherited = false, prefix = ''): string[] =>
      routes.flatMap(route => {
        const path = [prefix, route.path].filter(Boolean).join('/');
        const titled = inherited || route.title !== undefined;
        const own = (route.component || route.loadComponent) && !titled ? [path] : [];
        return [...own, ...untitled(route.children ?? [], titled, path)];
      });

    expect(untitled(CHALLENGES_ROUTES)).toEqual([]);
  });
});
