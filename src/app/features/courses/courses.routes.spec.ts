import { Type } from '@angular/core';
import { Route } from '@angular/router';

import { COURSES_ROUTES } from './courses.routes';
import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { AccessDeniedPageComponent } from './pages/access-denied-page/access-denied-page.component';
import { CohortParticipantsPageComponent } from './pages/cohort-participants-page/cohort-participants-page.component';
import { CohortSettingsPageComponent } from './pages/cohort-settings-page/cohort-settings-page.component';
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

    for (const section of [
      'general',
      'participants',
      'roster',
      'import',
      'pending-requests',
      'settings',
    ]) {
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

  it('lazy loads the participants page for the participants section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const participants = children.find(child => child.path === 'participants');
    if (!participants?.loadComponent) {
      throw new Error('participants is not lazy loaded');
    }

    expect((await participants.loadComponent()) as Type<unknown>).toBe(
      CohortParticipantsPageComponent,
    );
    expect(participants.data?.['title']).toBe('Participantes');
  });

  it('lazy loads the submodule page for the generic cohort sections', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const byPath = new Map(children.map(child => [child.path, child]));

    for (const section of ['attendance', 'grades']) {
      const loadComponent = byPath.get(section)?.loadComponent;
      if (!loadComponent) {
        throw new Error(`${section} is not lazy loaded`);
      }
      expect((await loadComponent()) as Type<unknown>).toBe(CohortSubmodulePageComponent);
    }
  });

  it('redirects roster, import, and pending-requests to participants', () => {
    const children = routeAt(':cohortId').children ?? [];
    const roster = children.find(child => child.path === 'roster');
    const importRoute = children.find(child => child.path === 'import');
    const pending = children.find(child => child.path === 'pending-requests');

    expect(roster?.redirectTo).toBe('participants');
    expect(roster?.pathMatch).toBe('full');
    expect(importRoute?.redirectTo).toBe('participants');
    expect(importRoute?.pathMatch).toBe('full');
    expect(pending?.redirectTo).toBe('participants');
    expect(pending?.pathMatch).toBe('full');
  });

  it('lazy loads the settings page for the settings section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const settings = children.find(child => child.path === 'settings');
    if (!settings?.loadComponent) {
      throw new Error('settings is not lazy loaded');
    }

    expect((await settings.loadComponent()) as Type<unknown>).toBe(CohortSettingsPageComponent);
  });

  it('lazy loads the access denied page', async () => {
    const loadComponent = routeAt('access-denied').loadComponent;
    if (!loadComponent) {
      throw new Error('access-denied is not lazy loaded');
    }

    expect((await loadComponent()) as Type<unknown>).toBe(AccessDeniedPageComponent);
  });
});
