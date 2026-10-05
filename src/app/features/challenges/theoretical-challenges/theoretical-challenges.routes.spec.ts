import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { localRoleGuard, THEORETICAL_CHALLENGES_ROUTES } from './theoretical-challenges.routes';

describe('theoretical challenge authorization', () => {
  const role = signal<Role | undefined>(undefined);
  const tokenStore = {
    hasAnyRole: (allowed: Role[]): boolean => {
      const current = role();
      return current !== undefined && allowed.includes(current);
    },
  };

  beforeEach(() => {
    role.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: tokenStore },
        // AuthService keeps the legacy role names; the guard must not read them.
        { provide: AuthService, useValue: { roles: signal('teacher') } },
      ],
    });
  });

  for (const required of ['PROFESSOR', 'STUDENT'] as const) {
    it(`allows the ${required} role`, () => {
      role.set(required);
      expect(TestBed.runInInjectionContext(() => localRoleGuard(required)())).toBe(true);
    });

    for (const actual of [
      undefined,
      'ADMIN',
      required === 'PROFESSOR' ? 'STUDENT' : 'PROFESSOR',
    ] as const) {
      it(`denies ${actual ?? 'missing role'} when ${required} is required`, () => {
        role.set(actual);
        const result = TestBed.runInInjectionContext(() => localRoleGuard(required)());
        expect(result instanceof UrlTree).toBe(true);
        expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/dashboard');
      });
    }
  }

  for (const route of THEORETICAL_CHALLENGES_ROUTES.filter(route => route.loadComponent)) {
    it(`protects the mounted ${route.path} route`, () => {
      const required = route.path?.startsWith('attempts/') ? 'STUDENT' : 'PROFESSOR';
      expect(route.canActivate?.length).toBe(1);
      const guard = route.canActivate![0] as () => true | UrlTree;
      role.set(required);
      expect(TestBed.runInInjectionContext(guard)).toBe(true);
      role.set(required === 'STUDENT' ? 'PROFESSOR' : 'STUDENT');
      expect(TestBed.runInInjectionContext(guard) instanceof UrlTree).toBe(true);
    });
  }

  it('never puts a guard on a redirect, which the router rejects for the whole slice (NG04014)', () => {
    const guardedRedirects = THEORETICAL_CHALLENGES_ROUTES.filter(
      route => route.redirectTo !== undefined && route.canActivate !== undefined,
    ).map(route => route.path);

    expect(guardedRedirects).toEqual([]);
  });

  it('keeps the shortcut to a new quiz behind the professor guard of the authoring route', () => {
    const shortcut = THEORETICAL_CHALLENGES_ROUTES.find(route => route.path === 'quizzes/new');
    const authoring = THEORETICAL_CHALLENGES_ROUTES.find(
      route => route.path === 'authoring/:challengeId',
    );

    expect(shortcut?.redirectTo).toMatch(/^authoring\//);
    expect(authoring?.canActivate?.length).toBe(1);
  });
});
