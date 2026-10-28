import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';

import { Role } from '../../core/models/auth.model';
import { TokenStoreService } from '../../core/services/token-store.service';
import { CoursesService } from '../courses/data-access/courses.service';
import { CatalogSummaryService } from './data-access/catalog-summary.service';
import { DEFAULT_HEADING } from './pages/catalog-manage-list-page/catalog-manage-list-page.component';
import { MARKETPLACE_ROUTES } from './marketplace.routes';

@Component({ standalone: true, template: '' })
class Blank {}

/** Only the slice of TokenStoreService permissionGuard and PermissionsService read. */
interface TokenStoreStub {
  isAuthenticated: () => boolean;
  roles: () => Role[];
  isAdmin: () => boolean;
  hasAnyRole: (allowed: Role[]) => boolean;
}

function stubStore(roles: Role[]): TokenStoreStub {
  return {
    isAuthenticated: () => true,
    roles: () => roles,
    isAdmin: () => roles.includes('ADMIN'),
    hasAnyRole: (allowed: Role[]) => roles.some(role => allowed.includes(role)),
  };
}

/** Config path of the screen on display, joined from the routes it hangs from. */
function screenPath(router: Router): string {
  const parts: string[] = [];
  let node = router.routerState.snapshot.root.firstChild?.firstChild ?? null;
  for (; node; node = node.firstChild) {
    if (node.routeConfig?.path) parts.push(node.routeConfig.path);
  }
  return parts.join('/');
}

function setup(roles: Role[]): Router {
  TestBed.configureTestingModule({
    providers: [
      provideSpanishI18n(),
      provideRouter([
        { path: 'dashboard', component: Blank },
        {
          path: 'marketplace',
          children: MARKETPLACE_ROUTES.map(route =>
            route.redirectTo === undefined ? { ...route, component: Blank } : route,
          ),
        },
      ]),
      { provide: TokenStoreService, useValue: stubStore(roles) },
    ],
  });
  return TestBed.inject(Router);
}

describe('MARKETPLACE_ROUTES · /marketplace entry point', () => {
  it('shows a PROFESSOR the cohort picker, titled as managing vitrinas', async () => {
    const router = setup(['PROFESSOR']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace');

    expect(router.url).toBe('/marketplace');
    const matched = router.routerState.snapshot.root.firstChild?.firstChild;
    expect(matched?.routeConfig?.canMatch?.length).toBe(1);
    expect(matched?.data['heading']).toBe(DEFAULT_HEADING);
  });

  it.each<Role>(['STUDENT', 'GESTOR', 'ADMIN'])(
    'gives %s the course picker in enter mode, without redirecting',
    async role => {
      const router = setup([role]);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/marketplace');

      expect(router.url).toBe('/marketplace');
      const matched = router.routerState.snapshot.root.firstChild?.firstChild;
      expect(matched?.routeConfig?.path).toBe('');
      expect(matched?.routeConfig?.canMatch).toBeUndefined();
      expect(matched?.data['mode']).toBe('enter');
    },
  );
});

describe('MARKETPLACE_ROUTES · manage cohort-picker route', () => {
  it('matches /marketplace/manage for a PROFESSOR', async () => {
    const router = setup(['PROFESSOR']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/manage');

    expect(router.url).toBe('/marketplace/manage');
    const matched = screenPath(router);
    expect(matched).toBe('manage');
  });

  it('redirects a STUDENT away from /marketplace/manage', async () => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/manage');

    expect(router.url).toBe('/dashboard');
  });

  it('redirects a GESTOR away from /marketplace/manage', async () => {
    const router = setup(['GESTOR']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/manage');

    expect(router.url).toBe('/dashboard');
  });
});

describe('MARKETPLACE_ROUTES · picker heading through the real router input binding', () => {
  const emptyPage = signal({ content: [], totalElements: 0, totalPages: 0 });
  const idleResource = {
    value: emptyPage.asReadonly(),
    isLoading: signal(false).asReadonly(),
    error: signal(undefined).asReadonly(),
    hasValue: (): boolean => true,
    reload: (): void => undefined,
  };

  let statusArgs: (() => string)[] = [];

  async function headingAt(url: string, roles: Role[]): Promise<string> {
    statusArgs = [];
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter(
          [
            { path: 'dashboard', component: Blank },
            { path: 'marketplace', children: MARKETPLACE_ROUTES },
          ],
          withComponentInputBinding(),
        ),
        { provide: TokenStoreService, useValue: stubStore(roles) },
        {
          provide: CoursesService,
          useValue: {
            getMyCohortsResource: (status: () => string): typeof idleResource => {
              statusArgs.push(status);
              return idleResource;
            },
          },
        },
        {
          provide: CatalogSummaryService,
          useValue: { summaryResource: (): typeof idleResource => idleResource },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return (
      harness.routeNativeElement?.querySelector('generic-title, h1')?.textContent ?? ''
    ).trim();
  }

  it('keeps the "Vitrinas" heading at /marketplace/manage', async () => {
    expect(await headingAt('/marketplace/manage', ['PROFESSOR'])).toBe('Vitrinas');
  });

  it('shows the "Vitrinas" heading at /marketplace for a PROFESSOR', async () => {
    expect(await headingAt('/marketplace', ['PROFESSOR'])).toBe('Vitrinas');
  });

  it('shows the "Economía" heading at /marketplace for a STUDENT', async () => {
    expect(await headingAt('/marketplace', ['STUDENT'])).toBe('Economía');
  });

  it('asks Cursos only for the ACTIVE cohorts of a STUDENT at /marketplace', async () => {
    await headingAt('/marketplace', ['STUDENT']);

    expect(statusArgs.map(status => status())).toEqual(['ACTIVE']);
  });

  it('asks Cursos only for the ACTIVE cohorts of a PROFESSOR at /marketplace', async () => {
    await headingAt('/marketplace', ['PROFESSOR']);

    expect(statusArgs.map(status => status())).toEqual(['ACTIVE']);
  });

  it('asks Cursos for every status for a PROFESSOR at /marketplace/manage', async () => {
    await headingAt('/marketplace/manage', ['PROFESSOR']);

    expect(statusArgs.map(status => status())).toEqual(['ALL']);
  });
});

describe('MARKETPLACE_ROUTES · retired course screens', () => {
  it('only mounts the market pickers under /marketplace', () => {
    expect(MARKETPLACE_ROUTES.map(route => route.path)).toEqual(['', '', 'manage']);
    expect(MARKETPLACE_ROUTES.every(route => !route.children && !route.loadChildren)).toBe(true);
  });
});
