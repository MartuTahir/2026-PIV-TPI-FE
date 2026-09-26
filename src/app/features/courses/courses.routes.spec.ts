import { Type } from '@angular/core';
import { Route } from '@angular/router';

import { COURSES_ROUTES } from './courses.routes';
import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
import { AccessDeniedPageComponent } from './pages/access-denied-page/access-denied-page.component';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';

function routeAt(path: string): Route {
  const route = COURSES_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Route "${path}" is not defined`);
  }
  return route;
}

async function lazyComponentOf(route: Route): Promise<Type<unknown>> {
  if (!route.loadComponent) {
    throw new Error(`Route "${route.path}" is not lazy loaded`);
  }
  return (await route.loadComponent()) as Type<unknown>;
}

describe('COURSES_ROUTES', () => {
  it('protects every cohort-scoped route with the membership guard', () => {
    expect(routeAt(':courseId').canActivate).toEqual([cohortMembershipGuard]);
    expect(routeAt(':courseId/roster').canActivate).toEqual([cohortMembershipGuard]);
  });

  it('leaves the course list and the access denied page unguarded', () => {
    expect(routeAt('').canActivate).toBeUndefined();
    expect(routeAt('access-denied').canActivate).toBeUndefined();
  });

  it('declares access-denied before the cohort param route so it is not treated as a cohort id', () => {
    const paths = COURSES_ROUTES.map(route => route.path);
    expect(paths.indexOf('access-denied')).toBeLessThan(paths.indexOf(':courseId'));
  });

  it('lazy loads the access denied page', async () => {
    expect(await lazyComponentOf(routeAt('access-denied'))).toBe(AccessDeniedPageComponent);
  });

  it('lazy loads the roster route component', async () => {
    expect(await lazyComponentOf(routeAt(':courseId/roster'))).toBe(CourseListPageComponent);
  });
});
