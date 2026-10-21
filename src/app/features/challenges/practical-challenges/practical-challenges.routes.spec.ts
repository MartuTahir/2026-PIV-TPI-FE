import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  GuardResult,
  MaybeAsync,
  PartialMatchRouteSnapshot,
  CanMatchFn,
  provideRouter,
  Router,
  UrlTree,
} from '@angular/router';

import { describe, beforeEach, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { unsavedChangesGuard } from '../data-access/unsaved-changes.guard';
import { PRACTICAL_CHALLENGES_ROUTES } from './practical-challenges.routes';

describe('practical challenge authorization', () => {
  const role = signal<Role | undefined>(undefined);
  const authenticated = signal(false);
  const tokenStore = {
    isAuthenticated: (): boolean => authenticated(),
    hasAnyRole: (allowed: Role[]): boolean => {
      const current = role();
      return current !== undefined && allowed.includes(current);
    },
  };

  beforeEach(() => {
    role.set(undefined);
    authenticated.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: TokenStoreService, useValue: tokenStore },
      ],
    });
  });

  it('guards the mounted evidence route with the viewAttemptEvidence capability', () => {
    const evidenceRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'attempts/:intentoId/evidence',
    );
    const guards = evidenceRoute?.canMatch ?? [];
    expect(guards).toHaveLength(1);

    role.set('PROFESSOR');
    expect(runGuard(guards[0])).toBe(true);

    for (const deniedRole of ['STUDENT', 'ADMIN'] as const) {
      role.set(deniedRole);
      const result = runGuard(guards[0]);
      expect(result).toBeInstanceOf(UrlTree);
      if (!(result instanceof UrlTree)) throw new Error('Expected a dashboard redirect');
      expect(TestBed.inject(Router).serializeUrl(result)).toBe('/dashboard');
    }
  });

  it('mounts the teacher review of an attempt on the viewAttemptEvidence capability, in teacher mode', () => {
    const reviewRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'attempts/:attemptId/review',
    );
    const guards = reviewRoute?.canMatch ?? [];
    expect(guards).toHaveLength(1);
    expect(reviewRoute?.data).toEqual({ reviewMode: 'teacher' });
    expect(reviewRoute?.loadComponent).toBeTypeOf('function');

    role.set('PROFESSOR');
    expect(runGuard(guards[0])).toBe(true);

    for (const deniedRole of ['STUDENT', 'ADMIN'] as const) {
      role.set(deniedRole);
      const result = runGuard(guards[0]);
      expect(result).toBeInstanceOf(UrlTree);
      if (!(result instanceof UrlTree)) throw new Error('Expected a dashboard redirect');
      expect(TestBed.inject(Router).serializeUrl(result)).toBe('/dashboard');
    }
  });

  it('keeps the evidence route working alongside the teacher review', () => {
    const evidenceRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'attempts/:intentoId/evidence',
    );
    expect(evidenceRoute?.data).toBeUndefined();
    expect(evidenceRoute?.canMatch).toHaveLength(1);
  });

  it('lets anonymous visitors match the evidence route for the shell authGuard', () => {
    const evidenceRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'attempts/:intentoId/evidence',
    );
    authenticated.set(false);
    role.set(undefined);

    expect(runGuard(evidenceRoute?.canMatch?.[0])).toBe(true);
  });

  it('keeps editing capability-restricted and the student launch route unguarded', () => {
    const editRoute = PRACTICAL_CHALLENGES_ROUTES.find(route => route.path === 'edit/:challengeId');
    const editGuards = editRoute?.canMatch ?? [];
    expect(editGuards).toHaveLength(1);

    role.set('PROFESSOR');
    expect(runGuard(editGuards[0])).toBe(true);

    role.set('STUDENT');
    const deniedResult = runGuard(editGuards[0]);
    expect(deniedResult).toBeInstanceOf(UrlTree);
    if (!(deniedResult instanceof UrlTree)) throw new Error('Expected a dashboard redirect');
    expect(TestBed.inject(Router).serializeUrl(deniedResult)).toBe('/dashboard');

    const launchRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'attempts/:attemptId',
    );
    expect(launchRoute).toBeDefined();
    expect(launchRoute?.canMatch).toBeUndefined();
  });

  it('redirects legacy authoring links to the canonical editor route', () => {
    const legacyRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'authoring/:challengeId',
    );

    expect(legacyRoute?.pathMatch).toBe('full');
    expect(legacyRoute?.redirectTo).toBe('edit/:challengeId');
  });

  it('keeps the legacy setup route capability-restricted', () => {
    const setupRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'setup/:challengeId',
    );
    const guards = setupRoute?.canMatch ?? [];
    expect(guards).toHaveLength(1);

    role.set('PROFESSOR');
    expect(runGuard(guards[0])).toBe(true);

    role.set('STUDENT');
    const deniedResult = runGuard(guards[0]);
    expect(deniedResult).toBeInstanceOf(UrlTree);
  });

  it('asks the setup page before leaving it with unsaved work', () => {
    const setupRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'setup/:challengeId',
    );

    expect(setupRoute?.canDeactivate).toEqual([unsavedChangesGuard]);
  });

  it('mounts the Sokoban game for the student on a lazy route without a capability guard', () => {
    const sokobanRoute = PRACTICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'sokoban/:challengeId',
    );

    expect(sokobanRoute).toBeDefined();
    expect(sokobanRoute?.canMatch).toBeUndefined();
    expect(sokobanRoute?.loadComponent).toBeTypeOf('function');
    expect(TestBed.runInInjectionContext(() => (sokobanRoute?.title as () => string)())).toBe(
      'Depósito — Bloques de Código',
    );
  });
});

function runGuard(candidate: unknown): MaybeAsync<GuardResult> {
  if (typeof candidate !== 'function') throw new Error('Expected a functional canMatch guard');
  const guard = candidate as CanMatchFn;
  return TestBed.runInInjectionContext(() => guard({}, [], {} as PartialMatchRouteSnapshot));
}
