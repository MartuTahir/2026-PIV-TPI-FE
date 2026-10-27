import { TestBed } from '@angular/core/testing';
import { CanMatchFn, provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { Role } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { meWithRole } from '../../../testing/me-with-role.testing';
import { subjectsManagerGuard } from './subjects-manager.guard';

describe('subjectsManagerGuard', () => {
  let tokenStore: TokenStoreService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    tokenStore = TestBed.inject(TokenStoreService);
    router = TestBed.inject(Router);
  });

  function run(): ReturnType<typeof subjectsManagerGuard> {
    const snapshot = {} as Parameters<CanMatchFn>[2];
    return TestBed.runInInjectionContext(() => subjectsManagerGuard({}, [], snapshot));
  }

  function signIn(role: Role): void {
    tokenStore.setFromMe(meWithRole(role));
  }

  it('lets a platform GESTOR in', () => {
    signIn('GESTOR');

    expect(run()).toBe(true);
  });

  it.each<Role>(['PROFESSOR', 'STUDENT', 'ADMIN'])('sends a %s back to the course list', role => {
    signIn(role);

    const result = run();

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/courses');
  });

  it('leaves an anonymous visitor to the auth guard, which keeps the deep link', () => {
    expect(run()).toBe(true);
  });
});
