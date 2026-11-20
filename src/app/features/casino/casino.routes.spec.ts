import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { Role } from '../../core/models/auth.model';
import { TokenStoreService } from '../../core/services/token-store.service';
import { UserCapabilitiesService } from '../../core/services/user-capabilities.service';
import { CASINO_ROUTES } from './casino.routes';

@Component({ standalone: true, template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class BlankComponent {}

function blankRoutes(routes: Routes): Routes {
  return routes.map(route => ({
    ...route,
    ...(route.component || route.loadComponent
      ? { component: BlankComponent, loadComponent: undefined }
      : {}),
    ...(route.children ? { children: blankRoutes(route.children) } : {}),
  }));
}

function setup(roles: Role[], capabilityState: 'ready' | 'loading' = 'ready'): Router {
  const state = signal<'ready' | 'loading' | 'error'>(capabilityState);
  const canManage = roles.includes('PROFESSOR');
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'game-rooms', children: blankRoutes(CASINO_ROUTES) },
        { path: 'o/:slug/game-rooms', children: blankRoutes(CASINO_ROUTES) },
      ]),
      {
        provide: TokenStoreService,
        useValue: {
          isAuthenticated: (): boolean => true,
          roles: (): Role[] => roles,
          isAdmin: (): boolean => roles.includes('ADMIN'),
          hasAnyRole: (allowed: Role[]): boolean => roles.some(role => allowed.includes(role)),
          organizationId: (): string => 'org-1',
        },
      },
      {
        provide: UserCapabilitiesService,
        useValue: {
          state: state.asReadonly(),
          has: (code: string): boolean => canManage && code === 'market.catalog-management.read',
          ensureLoaded: (): Observable<'ready'> => {
            state.set('ready');
            return of('ready' as const);
          },
        },
      },
    ],
  });
  return TestBed.inject(Router);
}

describe('CASINO_ROUTES · staff room authoring guard', () => {
  it.each([
    ['/game-rooms/c-1/rooms/new', '/game-rooms/c-1'],
    ['/game-rooms/c-1/rooms/9/edit', '/game-rooms/c-1'],
    ['/o/utn/game-rooms/c-1/rooms/new', '/o/utn/game-rooms/c-1'],
    ['/o/utn/game-rooms/c-1/rooms/9/edit', '/o/utn/game-rooms/c-1'],
  ])('redirects a STUDENT from %s to %s', async (attempted, expected) => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(attempted);

    expect(router.url).toBe(expected);
  });

  it('waits for capabilities loading before redirecting a STUDENT', async () => {
    const router = setup(['STUDENT'], 'loading');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/game-rooms/c-1/rooms/new');

    expect(router.url).toBe('/game-rooms/c-1');
  });

  it.each(['/game-rooms/c-1/rooms/new', '/game-rooms/c-1/rooms/9/edit'])(
    'allows a PROFESSOR to open %s',
    async url => {
      const router = setup(['PROFESSOR']);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);

      expect(router.url).toBe(url);
    },
  );

  it.each([
    '/game-rooms',
    '/game-rooms/c-1',
    '/game-rooms/c-1/rooms/9',
    '/game-rooms/c-1/rooms/9/play',
  ])('still allows a STUDENT to open %s', async url => {
    const router = setup(['STUDENT']);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);

    expect(router.url).toBe(url);
  });
});
