import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { describe, expect, it } from 'vitest';

import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { professorAppealGuard } from './professor-appeal.guard';

function stubTokenStore(roles: Role[]): {
  roles: () => Role[];
  isAdmin: () => boolean;
  isAuthenticated: () => boolean;
} {
  return {
    roles: () => roles,
    isAdmin: () => roles.includes('ADMIN'),
    isAuthenticated: () => true,
  };
}

describe('professorAppealGuard (BR-01)', () => {
  function executeGuard(roles: Role[]): boolean | UrlTree {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: TokenStoreService, useValue: stubTokenStore(roles) },
      ],
    });

    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => professorAppealGuard(route, state)) as
      boolean | UrlTree;
  }

  it('allows access when user has PROFESSOR role', () => {
    const result = executeGuard(['PROFESSOR']);
    expect(result).toBe(true);
  });

  it('allows access when user has ADMIN role', () => {
    const result = executeGuard(['ADMIN']);
    expect(result).toBe(true);
  });

  it('redirects to /courses/access-denied when user is STUDENT', () => {
    const result = executeGuard(['STUDENT']);
    expect(result).toBeInstanceOf(UrlTree);
    const tree = result as UrlTree;
    expect(tree.toString()).toBe('/courses/access-denied');
  });

  it('redirects to /courses/access-denied when user has no roles', () => {
    const result = executeGuard([]);
    expect(result).toBeInstanceOf(UrlTree);
    const tree = result as UrlTree;
    expect(tree.toString()).toBe('/courses/access-denied');
  });
});
