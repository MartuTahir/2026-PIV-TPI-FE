import { Type } from '@angular/core';
import { Route } from '@angular/router';

import { COURSES_ROUTES } from './courses.routes';
import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { AccessDeniedPageComponent } from './pages/access-denied-page/access-denied-page.component';
import { CohortSubmodulePageComponent } from './pages/cohort-submodule-page/cohort-submodule-page.component';

function routeAt(path: string): Route {
  const route = COURSES_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Route "${path}" is not defined`);
  }
  return route;
}

describe('COURSES_ROUTES', () => {
  it('resolves membership before the professor layout guard on the cohort route', () => {
    expect(routeAt(':cohortId').canActivate).toEqual([cohortMembershipGuard, cohortProfessorGuard]);
  });

  it('nests every cohort section under the guarded cohort route', () => {
    const childPaths = (routeAt(':cohortId').children ?? []).map(child => child.path);

    for (const section of ['general', 'roster', 'pending-requests', 'settings']) {
      expect(childPaths).toContain(section);
    }
  });

  it('leaves the course list and the access denied page unguarded', () => {
    expect(routeAt('').canActivate).toBeUndefined();
    expect(routeAt('access-denied').canActivate).toBeUndefined();
  });

  it('declares access-denied before the cohort param route so it is not treated as a cohort id', () => {
    const paths = COURSES_ROUTES.map(route => route.path);

    expect(paths.indexOf('access-denied')).toBeLessThan(paths.indexOf(':cohortId'));
  });

  it('lazy loads the submodule page for every lazy cohort section', async () => {
    const lazySections = (routeAt(':cohortId').children ?? []).filter(child => child.loadComponent);

    expect(lazySections.length).toBeGreaterThan(0);
    for (const section of lazySections) {
      const loadComponent = section.loadComponent;
      if (!loadComponent) continue;
      expect((await loadComponent()) as Type<unknown>).toBe(CohortSubmodulePageComponent);
    }
  });

  it('lazy loads the access denied page', async () => {
    const loadComponent = routeAt('access-denied').loadComponent;
    if (!loadComponent) {
      throw new Error('access-denied is not lazy loaded');
    }

    expect((await loadComponent()) as Type<unknown>).toBe(AccessDeniedPageComponent);
  });
});
