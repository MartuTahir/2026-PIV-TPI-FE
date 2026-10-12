import { Type } from '@angular/core';
import { Route } from '@angular/router';

import { COURSES_ROUTES } from './courses.routes';
import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { OfferDetailPageComponent } from '../marketplace/pages/offer-detail-page/offer-detail-page.component';
import { AccessDeniedPageComponent } from './pages/access-denied-page/access-denied-page.component';
import { CohortInvitationsPageComponent } from './pages/cohort-invitations-page/cohort-invitations-page.component';
import { CohortRosterPageComponent } from './pages/cohort-roster-page/cohort-roster-page.component';
import { CohortGroupsPageComponent } from './pages/cohort-groups-page/cohort-groups-page.component';
import { CohortSettingsPageComponent } from './pages/cohort-settings-page/cohort-settings-page.component';
import { CohortSubmodulePageComponent } from './pages/cohort-submodule-page/cohort-submodule-page.component';
import { CsvImportPageComponent } from './pages/csv-import-page/csv-import-page.component';
import { PendingRequestsPageComponent } from './pages/pending-requests-page/pending-requests-page.component';
import { SectionSettingsPageComponent } from './pages/section-settings-page/section-settings-page.component';

function routeAt(path: string): Route {
  const route = COURSES_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Route "${path}" is not defined`);
  }
  return route;
}

describe('COURSES_ROUTES', () => {
  it('resolves membership on the cohort route and guards professor subroutes', () => {
    expect(routeAt(':cohortId').canActivate).toEqual([cohortMembershipGuard]);
    const children = routeAt(':cohortId').children ?? [];
    for (const subroute of [
      'roster',
      'import',
      'invitations',
      'pending-requests',
      'attendance',
      'grades',
      'groups',
      'settings',
    ]) {
      const child = children.find(c => c.path === subroute);
      expect(child?.canActivate).toEqual([cohortProfessorGuard]);
    }
  });

  it('nests every cohort section under the guarded cohort route', () => {
    const childPaths = (routeAt(':cohortId').children ?? []).map(child => child.path);

    for (const section of [
      'general',
      'roster',
      'import',
      'pending-requests',
      'groups',
      'invitations',
      'settings',
    ]) {
      expect(childPaths).toContain(section);
    }
  });

  it('redirects the retired sections tab to the integrated general page', () => {
    const sections = (routeAt(':cohortId').children ?? []).find(child => child.path === 'sections');

    expect(sections?.redirectTo).toBe('general');
    expect(sections?.pathMatch).toBe('full');
  });

  it('lazy loads section settings inside the cohort layout', async () => {
    const settings = (routeAt(':cohortId').children ?? []).find(
      child => child.path === 'general/sections/:sectionId/settings',
    );
    if (!settings?.loadComponent) throw new Error('section settings is not lazy loaded');

    expect((await settings.loadComponent()) as Type<unknown>).toBe(SectionSettingsPageComponent);
  });

  it('leaves the course list and the access denied page unguarded', () => {
    expect(routeAt('').canActivate).toBeUndefined();
    expect(routeAt('access-denied').canActivate).toBeUndefined();
  });

  it('declares access-denied before the cohort param route so it is not treated as a cohort id', () => {
    const paths = COURSES_ROUTES.map(route => route.path);

    expect(paths.indexOf('access-denied')).toBeLessThan(paths.indexOf(':cohortId'));
  });

  it('declares the trade deep link before the guarded cohort param route', () => {
    const paths = COURSES_ROUTES.map(route => route.path);

    expect(paths.indexOf(':courseId/trades/:tradeItemId')).toBeLessThan(paths.indexOf(':cohortId'));
  });

  it('lazy loads the marketplace offer detail for trade deep links', async () => {
    const loadComponent = routeAt(':courseId/trades/:tradeItemId').loadComponent;
    if (!loadComponent) {
      throw new Error('trade deep link is not lazy loaded');
    }

    expect((await loadComponent()) as Type<unknown>).toBe(OfferDetailPageComponent);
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

  it('lazy loads the roster page for the roster section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const roster = children.find(child => child.path === 'roster');
    if (!roster?.loadComponent) {
      throw new Error('roster is not lazy loaded');
    }

    expect((await roster.loadComponent()) as Type<unknown>).toBe(CohortRosterPageComponent);
  });

  it('lazy loads the groups page for the groups section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const groups = children.find(child => child.path === 'groups');
    if (!groups?.loadComponent) {
      throw new Error('groups is not lazy loaded');
    }

    expect((await groups.loadComponent()) as Type<unknown>).toBe(CohortGroupsPageComponent);
  });

  it('lazy loads the csv import page for the import section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const importRoute = children.find(child => child.path === 'import');
    if (!importRoute?.loadComponent) {
      throw new Error('import is not lazy loaded');
    }

    expect((await importRoute.loadComponent()) as Type<unknown>).toBe(CsvImportPageComponent);
  });

  it('lazy loads the invitations panel for the invitations section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const invitations = children.find(child => child.path === 'invitations');
    if (!invitations?.loadComponent) {
      throw new Error('invitations is not lazy loaded');
    }

    expect((await invitations.loadComponent()) as Type<unknown>).toBe(
      CohortInvitationsPageComponent,
    );
  });

  it('lazy loads the pending requests page for the pending-requests section', async () => {
    const children = routeAt(':cohortId').children ?? [];
    const pending = children.find(child => child.path === 'pending-requests');
    if (!pending?.loadComponent) {
      throw new Error('pending-requests is not lazy loaded');
    }

    expect((await pending.loadComponent()) as Type<unknown>).toBe(PendingRequestsPageComponent);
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
