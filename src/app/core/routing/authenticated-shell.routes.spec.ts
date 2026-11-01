import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { afterEach, describe, expect, it } from 'vitest';

import {
  backofficeEntryGuard,
  teacherPanelOutsideBackofficeGuard,
} from './authenticated-shell.routes';
import { permissionGuard } from '../guards/permission.guard';
import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { TokenStoreService } from '../services/token-store.service';

@Component({ template: '' })
class BlankPage {}

/** The real nesting: `/o/:slug` and the legacy root both reach the same guarded `admin` route. */
function adminChildren(): Routes {
  return [
    { path: '', component: BlankPage },
    { path: 'settings', canMatch: [permissionGuard('openSystemSettings')], component: BlankPage },
    { path: 'settings/:section', component: BlankPage },
    { path: 'users', canMatch: [permissionGuard('readUsers')], component: BlankPage },
    { path: 'parameters', canMatch: [permissionGuard('readParameters')], component: BlankPage },
  ];
}

function routes(): Routes {
  return [
    {
      path: 'o/:slug',
      children: [
        {
          path: '',
          children: [
            { path: 'admin', canMatch: [backofficeEntryGuard], children: adminChildren() },
            { path: 'dashboard', component: BlankPage },
          ],
        },
      ],
    },
    {
      path: '',
      children: [
        { path: 'admin', canMatch: [backofficeEntryGuard], children: adminChildren() },
        { path: 'dashboard', component: BlankPage },
      ],
    },
    { path: '**', component: BlankPage },
  ];
}

interface Account {
  readonly authenticated?: boolean;
  readonly organizationId?: string | null;
  readonly roles?: readonly string[];
  readonly permissions?: readonly string[];
}

/** Navigates the real router so `canMatch` receives the segments it gets in the application. */
async function navigate(
  url: string,
  account: Account = {},
  tree: Routes = routes(),
): Promise<string> {
  TestBed.resetTestingModule();
  const authenticated = account.authenticated ?? true;
  const organizationId = account.organizationId === undefined ? 'org-a' : account.organizationId;
  const roles = account.roles ?? ['ADMIN'];
  const permissions = new Set(account.permissions ?? []);

  TestBed.configureTestingModule({
    providers: [
      provideRouter(tree),
      {
        provide: TokenStoreService,
        useValue: {
          isAuthenticated: (): boolean => authenticated,
          organizationId: (): string | null => organizationId,
          hasAnyRole: (allowed: readonly string[]): boolean =>
            roles.some(role => allowed.includes(role)),
          isAdmin: (): boolean => roles.includes('ADMIN'),
        },
      },
      {
        provide: UserCapabilitiesService,
        useValue: {
          state: (): 'ready' => 'ready',
          has: (permission: string): boolean => permissions.has(permission),
        },
      },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return TestBed.inject(Router).url;
}

describe('backofficeEntryGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps the staff packs entering the whole Backoffice', async () => {
    const account: Account = {
      permissions: ['users.users.write', 'users.users.read', 'backoffice.settings.write'],
    };

    expect(await navigate('/o/slug-a/admin/users', account)).toBe('/o/slug-a/admin/users');
    expect(await navigate('/o/slug-a/admin/settings', account)).toBe('/o/slug-a/admin/settings');
  });

  it('lets a person with only backoffice.git.write into the settings screen', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings', { permissions: ['backoffice.git.write'] }),
    ).toBe('/o/slug-a/admin/settings');
  });

  it('follows the active organization instead of a fixed slug', async () => {
    expect(
      await navigate('/o/slug-b/admin/settings', {
        organizationId: 'org-b',
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-b/admin/settings');
  });

  it('sends a Git-only person away from every other Backoffice child', async () => {
    expect(await navigate('/o/slug-a/admin/users', { permissions: ['backoffice.git.write'] })).toBe(
      '/o/slug-a/dashboard',
    );
    expect(
      await navigate('/o/slug-b/admin/parameters', {
        organizationId: 'org-b',
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-b/dashboard');
  });

  it('does not widen the settings exception to deeper admin paths', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings/advanced', {
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-a/dashboard');
  });

  it('sends a person without any Backoffice permission away from settings', async () => {
    expect(await navigate('/o/slug-a/admin/settings')).toBe('/o/slug-a/dashboard');
  });

  it('denies a platform session without organization context', async () => {
    const platform: Account = {
      organizationId: null,
      permissions: ['users.users.write', 'backoffice.settings.write'],
    };

    expect(await navigate('/admin/settings', platform)).toBe('/dashboard');
  });

  it('keeps the GitHub callback deep link while the session is still hydrating', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings', {
        authenticated: false,
        permissions: [],
      }),
    ).toBe('/o/slug-a/admin/settings');
  });
});

/** Where the teacher panel opened: in the Backoffice shell or on the professor's own route. */
function teacherPanelRoutes(): Routes {
  const backofficePanel: Routes = [
    {
      path: 'reports/teacher',
      canMatch: [permissionGuard('openTeacherPanel')],
      component: BlankPage,
      data: { where: 'backoffice' },
    },
    {
      path: 'reports/teacher/:courseId',
      canMatch: [permissionGuard('viewTeacherPanel')],
      component: BlankPage,
      data: { where: 'backoffice' },
    },
  ];
  // Same shape as the real route: `TEACHER_PANEL_ROUTES` under `admin/reports/teacher`.
  const professorPanel: Route = {
    path: 'admin/reports/teacher',
    canMatch: [teacherPanelOutsideBackofficeGuard],
    children: [
      {
        path: '',
        canMatch: [permissionGuard('openTeacherPanel')],
        component: BlankPage,
        data: { where: 'outside' },
      },
      {
        path: ':courseId',
        canMatch: [permissionGuard('viewTeacherPanel')],
        component: BlankPage,
        data: { where: 'outside' },
      },
    ],
  };
  const backoffice: Route = {
    path: 'admin',
    canMatch: [backofficeEntryGuard],
    children: [...backofficePanel, ...adminChildren()],
  };
  return [
    {
      path: 'o/:slug',
      children: [
        {
          path: '',
          children: [professorPanel, backoffice, { path: 'dashboard', component: BlankPage }],
        },
      ],
    },
    { path: '**', component: BlankPage },
  ];
}

/** `data.where` of the deepest route the router activated. */
function openedIn(): unknown {
  let snapshot = TestBed.inject(Router).routerState.snapshot.root;
  while (snapshot.firstChild) {
    snapshot = snapshot.firstChild;
  }
  return snapshot.data['where'];
}

describe('teacherPanelOutsideBackofficeGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  const PROFESSOR: Account = { roles: ['PROFESSOR'], permissions: ['backoffice.reports.read'] };

  it('opens the teacher panel of a course to a PROFESSOR, who cannot enter the Backoffice', async () => {
    // GIVEN / WHEN
    const url = await navigate(
      '/o/slug-a/admin/reports/teacher/CURS-1',
      PROFESSOR,
      teacherPanelRoutes(),
    );

    // THEN
    expect(url).toBe('/o/slug-a/admin/reports/teacher/CURS-1');
    expect(openedIn()).toBe('outside');
  });

  it('lets a PROFESSOR pick a course on the panel without one', async () => {
    expect(await navigate('/o/slug-a/admin/reports/teacher', PROFESSOR, teacherPanelRoutes())).toBe(
      '/o/slug-a/admin/reports/teacher',
    );
    expect(openedIn()).toBe('outside');
  });

  it('keeps the Backoffice staff on the panel inside the Backoffice shell', async () => {
    // GIVEN: an ADMIN, who opens the Backoffice
    const admin: Account = { permissions: ['users.users.write', 'backoffice.reports.read'] };

    // WHEN
    const url = await navigate(
      '/o/slug-a/admin/reports/teacher/CURS-1',
      admin,
      teacherPanelRoutes(),
    );

    // THEN
    expect(url).toBe('/o/slug-a/admin/reports/teacher/CURS-1');
    expect(openedIn()).toBe('backoffice');
  });

  it('sends a STUDENT, who holds no report code, to the dashboard', async () => {
    expect(
      await navigate(
        '/o/slug-a/admin/reports/teacher/CURS-1',
        { roles: ['STUDENT'], permissions: [] },
        teacherPanelRoutes(),
      ),
    ).toBe('/o/slug-a/dashboard');
  });

  it('opens nothing else of the Backoffice to a PROFESSOR', async () => {
    // WHEN: any other Backoffice path falls to the Backoffice route
    const url = await navigate('/o/slug-a/admin/users', PROFESSOR, teacherPanelRoutes());

    // THEN: whose guard turns the professor away
    expect(url).toBe('/o/slug-a/dashboard');
  });
});
