import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  CanMatchFn,
  PartialMatchRouteSnapshot,
  Route,
  UrlTree,
  provideRouter,
} from '@angular/router';

import { Role } from '../../core/models/auth.model';
import { Capability } from '../../core/services/permissions.service';
import { TokenStoreService } from '../../core/services/token-store.service';

import { AdminRoutePlaceholderComponent } from './slices/08-resilience-error-api/ui/admin-route-placeholder.component';
import { BackofficeShellComponent } from './slices/08-resilience-error-api/backoffice-shell.component';
import { AdminAuditPageComponent } from './slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component';
import { ADMIN_ROUTES } from './admin.routes';
import { ParameterCatalogPageComponent } from './slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component';
import { ParameterHistoryPageComponent } from './slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component';
import { AdminDashboardHomeComponent } from './slices/07-admin-dashboard-shell/admin-dashboard-home.component';
import { AdminAccountsPageComponent } from './slices/03-admin-accounts/pages/admin-accounts-page/admin-accounts-page.component';

const BACKOFFICE_SHELL_ROUTE: Route | undefined = ADMIN_ROUTES.find(
  route => route.path === '' && Boolean(route.children),
);
const BACKOFFICE_ROUTES: Route[] = BACKOFFICE_SHELL_ROUTE?.children ?? [];

const REAL_ROUTE_PATHS = [
  '',
  'parameters',
  'parameters/:key/history',
  'admins',
  'llm/providers',
  'llm/models',
  'ingestion',
  'audit',
  'contracts',
];

const PLACEHOLDER_ROUTES: readonly (readonly [string, string])[] = [
  ['llm/golden-set/cases', 'Casos del golden set'],
  ['llm/golden-set/runs', 'Corridas del golden set'],
];

const REDIRECT_ROUTES: readonly (readonly [string, string])[] = [
  ['llm-providers', 'llm/providers'],
  ['calibration', 'llm/golden-set/runs'],
];

function findRoute(path: string): Route {
  const route = BACKOFFICE_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Expected the Backoffice routes to contain a route for path "${path}"`);
  }
  return route;
}

describe('ADMIN_ROUTES', () => {
  it('wraps the Backoffice screens in the shell that shows the ErrorApi notifications', async () => {
    expect(BACKOFFICE_SHELL_ROUTE).toBeDefined();
    expect(await BACKOFFICE_SHELL_ROUTE?.loadComponent?.()).toBe(BackofficeShellComponent);
    expect(BACKOFFICE_ROUTES.length).toBeGreaterThan(0);
  });

  const ALL_PATHS: readonly string[] = [
    ...REAL_ROUTE_PATHS,
    ...PLACEHOLDER_ROUTES.map(([path]) => path),
    ...REDIRECT_ROUTES.map(([path]) => path),
  ];

  for (const path of ALL_PATHS) {
    it(`defines a route for "${path}"`, () => {
      expect(BACKOFFICE_ROUTES.some(route => route.path === path)).toBe(true);
    });
  }

  for (const [path, target] of REDIRECT_ROUTES) {
    it(`redirects "${path}" to "${target}" with a full path match`, () => {
      const route = findRoute(path);

      expect(route.redirectTo).toBe(target);
      expect(route.pathMatch).toBe('full');
    });
  }

  const LAZY_LOADED_PATHS: readonly string[] = [
    ...REAL_ROUTE_PATHS,
    ...PLACEHOLDER_ROUTES.map(([path]) => path),
  ];

  for (const path of LAZY_LOADED_PATHS) {
    it(`lazy-loads "${path}" via loadComponent instead of an eager component`, () => {
      const route = findRoute(path);

      expect(typeof route.loadComponent).toBe('function');
      expect(route.component).toBeUndefined();
      expect(route.redirectTo).toBeUndefined();
    });
  }

  for (const [path, expectedTitle] of PLACEHOLDER_ROUTES) {
    it(`resolves "${path}" to the shared placeholder with a non-empty section title`, async () => {
      const route = findRoute(path);

      const resolvedComponent = await route.loadComponent?.();
      expect(resolvedComponent).toBe(AdminRoutePlaceholderComponent);

      const sectionTitle: unknown = route.data?.['sectionTitle'];
      expect(typeof sectionTitle).toBe('string');
      expect((sectionTitle as string).length).toBeGreaterThan(0);
      expect(sectionTitle).toBe(expectedTitle);
    });
  }

  const SLICE_SCREENS: readonly (readonly [string, Type<unknown>])[] = [
    ['', AdminDashboardHomeComponent],
    ['parameters', ParameterCatalogPageComponent],
    ['parameters/:key/history', ParameterHistoryPageComponent],
  ];

  for (const [path, screen] of SLICE_SCREENS) {
    it(`resolves "${path}" to its slice screen`, async () => {
      expect(await findRoute(path).loadComponent?.()).toBe(screen);
    });
  }

  it('resolves "admins" to the administrator accounts page of slice 03', async () => {
    const route = findRoute('admins');

    expect(await route.loadComponent?.()).toBe(AdminAccountsPageComponent);
  });

  it('resolves "audit" to the administrative audit page of slice 11', async () => {
    const route = findRoute('audit');

    expect(await route.loadComponent?.()).toBe(AdminAuditPageComponent);
  });

  it('keeps "parameters/:key/history" before "parameters"', () => {
    const historyIndex = BACKOFFICE_ROUTES.findIndex(
      route => route.path === 'parameters/:key/history',
    );
    const parametersIndex = BACKOFFICE_ROUTES.findIndex(route => route.path === 'parameters');

    expect(historyIndex).toBeGreaterThanOrEqual(0);
    expect(parametersIndex).toBeGreaterThanOrEqual(0);
    expect(historyIndex).toBeLessThan(parametersIndex);
  });

  it('redirects unknown sub-routes to the root admin path', () => {
    const wildcardRoute = BACKOFFICE_ROUTES.find(route => route.path === '**');
    expect(wildcardRoute).toBeDefined();
    expect(wildcardRoute?.redirectTo).toBe('');
    expect(wildcardRoute?.pathMatch).toBe('full');
  });

  it('declares the routes outside the shell before it, so its wildcard cannot capture them', () => {
    const shellIndex = ADMIN_ROUTES.findIndex(route => route === BACKOFFICE_SHELL_ROUTE);

    expect(shellIndex).toBe(ADMIN_ROUTES.length - 1);
  });

  it('keeps every Backoffice path reachable: none is shadowed by a route outside the shell', () => {
    const outerPaths = new Set(
      ADMIN_ROUTES.filter(route => route !== BACKOFFICE_SHELL_ROUTE).map(route => route.path),
    );

    const shadowedPaths = BACKOFFICE_ROUTES.map(route => route.path).filter(path =>
      outerPaths.has(path),
    );

    expect(shadowedPaths).toEqual([]);
  });
});

/** Routes whose `canMatch` guard must stay pinned (05-N3, guard specs). */
const VIEWABLE_ROUTES: readonly { path: string; capability: Capability }[] = [
  { path: 'parameters', capability: 'viewGlobalConfig' },
];

/** Routes reserved to the ADMIN: editing the configuration is ADMIN-only. */
const ADMIN_ONLY_ROUTES: readonly { path: string; capability: Capability }[] = [
  { path: 'users/new', capability: 'createUsers' },
  { path: 'settings', capability: 'editGlobalConfig' },
  { path: 'llm/providers', capability: 'editGlobalConfig' },
];

/** Only the slice of TokenStoreService the guards and PermissionsService read. */
function stubStoreForGuards(authenticated: boolean, roles: Role[]) {
  return {
    isAuthenticated: () => authenticated,
    roles: () => roles,
    isAdmin: () => roles.includes('ADMIN'),
    hasAnyRole: (allowed: Role[]) => roles.some(role => allowed.includes(role)),
    accountStatus: () => 'ACTIVE' as const,
    mustChangePassword: () => false,
    onboardingPending: () => false,
  };
}

/** Finds a route whether it is declared outside the shell or among its children. */
function findAnyRoute(path: string): Route {
  const route =
    ADMIN_ROUTES.find(candidate => candidate.path === path) ??
    BACKOFFICE_ROUTES.find(candidate => candidate.path === path);
  if (!route) {
    throw new Error(`Expected the Admin routes to contain a route for path "${path}"`);
  }
  return route;
}

describe('admin route guards (05-N3)', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(authenticated: boolean, roles: Role[]): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: stubStoreForGuards(authenticated, roles) },
      ],
    });
  }

  function runGuard(route: Route): unknown {
    const guard = route.canMatch?.[0] as CanMatchFn | undefined;
    if (!guard) {
      throw new Error(`Expected route "${route.path}" to declare a guard`);
    }
    return TestBed.runInInjectionContext(() => guard(route, [], {} as PartialMatchRouteSnapshot));
  }

  for (const { path, capability } of [...VIEWABLE_ROUTES, ...ADMIN_ONLY_ROUTES]) {
    it(`guards "${path}" with a single ${capability} canMatch`, () => {
      expect(findAnyRoute(path).canMatch?.length).toBe(1);
    });

    it(`lets an anonymous visitor pass through "${path}" so the shell keeps the deep link`, () => {
      const route = findAnyRoute(path);
      setup(false, []);
      expect(runGuard(route)).toBe(true);
    });
  }

  for (const { path, capability } of VIEWABLE_ROUTES) {
    it(`lets an ADMIN through "${path}" (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['ADMIN']);
      expect(runGuard(route)).toBe(true);
    });

    it(`lets a PROFESSOR through "${path}" read-only (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['PROFESSOR']);
      expect(runGuard(route)).toBe(true);
    });

    it(`lets a GESTOR through "${path}" read-only (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['GESTOR']);
      expect(runGuard(route)).toBe(true);
    });

    it(`redirects a STUDENT from "${path}" to /dashboard (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['STUDENT']);
      const result = runGuard(route);
      expect(result).toBeInstanceOf(UrlTree);
      expect((result as UrlTree).toString()).toBe('/dashboard');
    });
  }

  for (const { path, capability } of ADMIN_ONLY_ROUTES) {
    it(`lets an ADMIN through "${path}" (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['ADMIN']);
      expect(runGuard(route)).toBe(true);
    });

    it(`redirects a GESTOR from "${path}" to /dashboard (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['GESTOR']);
      const result = runGuard(route);
      expect(result).toBeInstanceOf(UrlTree);
      expect((result as UrlTree).toString()).toBe('/dashboard');
    });

    it(`redirects a PROFESSOR from "${path}" to /dashboard (${capability})`, () => {
      const route = findAnyRoute(path);
      setup(true, ['PROFESSOR']);
      const result = runGuard(route);
      expect(result).toBeInstanceOf(UrlTree);
      expect((result as UrlTree).toString()).toBe('/dashboard');
    });
  }
});
