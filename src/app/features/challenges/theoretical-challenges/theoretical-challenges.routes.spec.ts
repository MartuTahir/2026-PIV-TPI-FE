import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { localRoleGuard, THEORETICAL_CHALLENGES_ROUTES } from './theoretical-challenges.routes';

describe('theoretical challenge authorization', () => {
  const role = signal<string | undefined>(undefined);

  beforeEach(() => {
    role.set(undefined);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { roles: role } }],
    });
  });

  for (const required of ['PROFESSOR', 'STUDENT']) {
    it(`allows the ${required} role`, () => {
      role.set(required);
      expect(TestBed.runInInjectionContext(() => localRoleGuard(required)())).toBe(true);
    });

    for (const actual of [undefined, 'ADMIN', required === 'PROFESSOR' ? 'STUDENT' : 'PROFESSOR']) {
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
});
