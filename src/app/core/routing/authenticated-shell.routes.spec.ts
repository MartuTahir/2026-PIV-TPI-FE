import { TestBed } from '@angular/core/testing';
import { PartialMatchRouteSnapshot, UrlSegment, UrlTree, provideRouter } from '@angular/router';

import { afterEach, describe, expect, it } from 'vitest';

import { backofficeEntryGuard } from './authenticated-shell.routes';
import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { TokenStoreService } from '../services/token-store.service';

function session(granted: readonly string[], organizationId: string | null = 'org-a'): void {
  const permissions = new Set(granted);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: TokenStoreService,
        useValue: {
          isAuthenticated: (): boolean => true,
          organizationId: (): string | null => organizationId,
          hasAnyRole: (allowed: readonly string[]): boolean =>
            allowed.includes('ADMIN') || allowed.includes('GESTOR'),
          isAdmin: (): boolean => true,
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
}

function run(path: string[]): unknown {
  const segments = path.map(segment => new UrlSegment(segment, {}));
  return TestBed.runInInjectionContext(() =>
    backofficeEntryGuard({ path: 'admin' }, segments, {} as PartialMatchRouteSnapshot),
  );
}

function redirectOf(result: unknown): string {
  expect(result).toBeInstanceOf(UrlTree);
  return (result as UrlTree).toString();
}

describe('backofficeEntryGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps the staff packs entering the whole Backoffice', () => {
    session(['users.users.write']);

    expect(run(['admin'])).toBe(true);
    expect(run(['admin', 'settings'])).toBe(true);
  });

  it('lets a person with only backoffice.git.write into the organization Git screen', () => {
    session(['backoffice.git.write']);

    expect(run(['admin', 'git-integration'])).toBe(true);
  });

  it('sends that same person away from every other Backoffice child', () => {
    session(['backoffice.git.write']);

    expect(redirectOf(run(['admin']))).toBe('/dashboard');
    expect(redirectOf(run(['admin', 'settings']))).toBe('/dashboard');
    expect(redirectOf(run(['admin', 'users']))).toBe('/dashboard');
  });

  it('sends a person without any Backoffice permission away from the Git screen', () => {
    session([]);

    expect(redirectOf(run(['admin', 'git-integration']))).toBe('/dashboard');
  });

  it('lets an anonymous visitor through so the shell keeps the deep link', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: TokenStoreService,
          useValue: {
            isAuthenticated: (): boolean => false,
          },
        },
      ],
    });

    expect(run(['admin', 'git-integration'])).toBe(true);
  });
});
