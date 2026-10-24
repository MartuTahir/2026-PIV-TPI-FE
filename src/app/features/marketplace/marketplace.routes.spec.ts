import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';

import { BreadcrumbService } from '../../core/layout/breadcrumb/breadcrumb.service';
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
  organizationId: () => string | null;
}

function stubStore(roles: Role[]): TokenStoreStub {
  return {
    isAuthenticated: () => true,
    roles: () => roles,
    isAdmin: () => roles.includes('ADMIN'),
    hasAnyRole: (allowed: Role[]) => roles.some(role => allowed.includes(role)),
    // An organization session: a platform one (null) is denied every organization capability.
    organizationId: () => 'org-1',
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

  it.each<Role>(['STUDENT', 'GESTOR', 'PROFESSOR'])(
    'still resolves the existing per-course manage route for %s',
    async role => {
      const router = setup([role]);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/marketplace/manage/c-1');

      expect(router.url).toBe('/marketplace/manage/c-1');
      const matched = screenPath(router);
      expect(matched).toBe('manage/:courseId');
    },
  );

  it('still matches the publish sub-route of a cohort', async () => {
    const router = setup(['PROFESSOR']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/manage/c-1/publish');

    expect(router.url).toBe('/marketplace/manage/c-1/publish');
  });

  it.each<Role>(['STUDENT', 'GESTOR'])(
    'keeps %s on the publish sub-route, with no route guard (professor-catalog-entry ext. 1)',
    async role => {
      const router = setup([role]);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/marketplace/manage/c-1/publish');

      expect(router.url).toBe('/marketplace/manage/c-1/publish');
      const matched = screenPath(router);
      expect(matched).toBe('manage/:courseId/publish');
    },
  );

  it.each<Role>(['STUDENT', 'GESTOR'])(
    'keeps %s on the edit sub-route, with no route guard (professor-catalog-entry ext. 1)',
    async role => {
      const router = setup([role]);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/marketplace/manage/c-1/edit/o-1');

      expect(router.url).toBe('/marketplace/manage/c-1/edit/o-1');
      const matched = screenPath(router);
      expect(matched).toBe('manage/:courseId/edit/:offerId');
    },
  );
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

describe('MARKETPLACE_ROUTES · course market sections', () => {
  it('resolves /marketplace/course/:courseId/auctions', async () => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/course/c-1/auctions');

    expect(router.url).toBe('/marketplace/course/c-1/auctions');
    const matched = router.routerState.snapshot.root.firstChild?.firstChild;
    expect(matched?.routeConfig?.path).toBe('course/:courseId/auctions');
    expect(matched?.data['title']).toBe('marketplace.misc.comingSoon.auctionsTitle');
    expect(matched?.data['icon']).toBe('clock');
  });

  it.each([
    ['/marketplace/course/c-1/goals', 'course/:courseId/goals'],
    ['/marketplace/course/c-1/goals/42', 'course/:courseId/goals/:goalId'],
  ])('resolves %s to %s', async (url, expectedPath) => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);

    expect(router.url).toBe(url);
    const matched = router.routerState.snapshot.root.firstChild?.firstChild;
    expect(matched?.routeConfig?.path).toBe(expectedPath);
  });
});

describe('MARKETPLACE_ROUTES · legacy auctions path', () => {
  it('sends /marketplace/auctions to the course picker instead of course-less auctions', async () => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/auctions');

    expect(router.url).toBe('/marketplace');
  });
});

describe('MARKETPLACE_ROUTES · course-scoped offers and inventory', () => {
  it.each(['/marketplace/offers/7', '/marketplace/inventory'])(
    'sends the course-less %s to the course picker',
    async url => {
      const router = setup(['STUDENT']);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);

      expect(router.url).toBe('/marketplace');
    },
  );

  it.each([['/marketplace/course/c-1/offers/7', 'course/:courseId/offers/:offerId']])(
    'resolves %s under the course',
    async (url, path) => {
      const router = setup(['STUDENT']);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);

      expect(router.url).toBe(url);
      expect(router.routerState.snapshot.root.firstChild?.firstChild?.routeConfig?.path).toBe(path);
    },
  );
});

describe('course inventory route', () => {
  it('keeps the per-course item list reachable from the course market', async () => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/course/c-1/inventory');
    expect(router.url).toBe('/marketplace/course/c-1/inventory');
    expect(router.routerState.snapshot.root.firstChild?.firstChild?.routeConfig?.path).toBe(
      'course/:courseId/inventory',
    );
  });
});

describe('personal course purchase history route', () => {
  it('keeps the selected course in the personal-history route', async () => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/marketplace/course/course-1/orders');
    expect(router.url).toBe('/marketplace/course/course-1/orders');
    expect(router.routerState.snapshot.root.firstChild?.firstChild?.paramMap.get('courseId')).toBe(
      'course-1',
    );
  });
});

describe('MARKETPLACE_ROUTES · breadcrumb of the management screens', () => {
  async function trailAt(url: string): Promise<string[]> {
    const router = setup(['PROFESSOR']);
    const crumbs = TestBed.inject(BreadcrumbService);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    expect(router.url).toBe(url);
    return crumbs.items().map(item => item.label);
  }

  it.each([
    ['/marketplace/manage/c-1', ['Mercado', 'Gestión', 'Catálogo']],
    ['/marketplace/manage/c-1/publish', ['Mercado', 'Gestión', 'Catálogo', 'Publicar ítem']],
    ['/marketplace/manage/c-1/goals', ['Mercado', 'Gestión', 'Catálogo', 'Metas colectivas']],
    [
      '/marketplace/manage/c-1/goals/g-1',
      ['Mercado', 'Gestión', 'Catálogo', 'Metas colectivas', 'Detalle de la meta'],
    ],
    [
      '/marketplace/manage/c-1/goals/g-1/edit',
      [
        'Mercado',
        'Gestión',
        'Catálogo',
        'Metas colectivas',
        'Detalle de la meta',
        'Editar meta colectiva',
      ],
    ],
    ['/marketplace/manage/c-1/sales', ['Mercado', 'Gestión', 'Catálogo', 'Análisis']],
    ['/marketplace/manage/c-1/auctions', ['Mercado', 'Gestión', 'Catálogo', 'Subastas']],
    [
      '/marketplace/manage/c-1/auctions/new',
      ['Mercado', 'Gestión', 'Catálogo', 'Subastas', 'Nueva subasta'],
    ],
    [
      '/marketplace/manage/c-1/auctions/a-1/edit',
      ['Mercado', 'Gestión', 'Catálogo', 'Subastas', 'Detalle de subasta', 'Editar subasta'],
    ],
  ])('shows every level it hangs from at %s', async (url, expected) => {
    expect(await trailAt(url)).toEqual(expected);
  });
});
