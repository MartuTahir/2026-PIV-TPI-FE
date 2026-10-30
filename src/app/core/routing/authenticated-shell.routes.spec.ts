import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { afterEach, describe, expect, it } from 'vitest';

import { backofficeEntryGuard } from './authenticated-shell.routes';
import { permissionGuard } from '../guards/permission.guard';
import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { TokenStoreService } from '../services/token-store.service';

@Component({ template: '' })
class BlankPage {}

/** The real nesting: `/o/:slug` and the legacy root both reach the same guarded `admin` route. */
function adminChildren(): Routes {
  return [
    { path: '', component: BlankPage },
    { path: 'settings', canMatch: [permissionGuard('openSystemSettings')], component: BlankPage },
    { path: 'settings/:section', component: BlankPage },
    { path: 'users', canMatch: [permissionGuard('readUsers')], component: BlankPage },
    { path: 'parameters', canMatch: [permissionGuard('readParameters')], component: BlankPage },
  ];
}

function routes(): Routes {
  return [
    {
      path: 'o/:slug',
      children: [
        {
          path: '',
          children: [
            { path: 'admin', canMatch: [backofficeEntryGuard], children: adminChildren() },
            { path: 'dashboard', component: BlankPage },
          ],
        },
      ],
    },
    {
      path: '',
      children: [
        { path: 'admin', canMatch: [backofficeEntryGuard], children: adminChildren() },
        { path: 'dashboard', component: BlankPage },
      ],
    },
    { path: '**', component: BlankPage },
  ];
}

interface Account {
  readonly authenticated?: boolean;
  readonly organizationId?: string | null;
  readonly roles?: readonly string[];
  readonly permissions?: readonly string[];
}

/** Navigates the real router so `canMatch` receives the segments it gets in the application. */
async function navigate(url: string, account: Account = {}): Promise<string> {
  TestBed.resetTestingModule();
  const authenticated = account.authenticated ?? true;
  const organizationId = account.organizationId === undefined ? 'org-a' : account.organizationId;
  const roles = account.roles ?? ['ADMIN'];
  const permissions = new Set(account.permissions ?? []);

  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes()),
      {
        provide: TokenStoreService,
        useValue: {
          isAuthenticated: (): boolean => authenticated,
          organizationId: (): string | null => organizationId,
          hasAnyRole: (allowed: readonly string[]): boolean =>
            roles.some(role => allowed.includes(role)),
          isAdmin: (): boolean => roles.includes('ADMIN'),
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

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return TestBed.inject(Router).url;
}

describe('backofficeEntryGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('keeps the staff packs entering the whole Backoffice', async () => {
    const account: Account = {
      permissions: ['users.users.write', 'users.users.read', 'backoffice.settings.write'],
    };

    expect(await navigate('/o/slug-a/admin/users', account)).toBe('/o/slug-a/admin/users');
    expect(await navigate('/o/slug-a/admin/settings', account)).toBe('/o/slug-a/admin/settings');
  });

  it('lets a person with only backoffice.git.write into the settings screen', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings', { permissions: ['backoffice.git.write'] }),
    ).toBe('/o/slug-a/admin/settings');
  });

  it('follows the active organization instead of a fixed slug', async () => {
    expect(
      await navigate('/o/slug-b/admin/settings', {
        organizationId: 'org-b',
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-b/admin/settings');
  });

  it('sends a Git-only person away from every other Backoffice child', async () => {
    expect(await navigate('/o/slug-a/admin/users', { permissions: ['backoffice.git.write'] })).toBe(
      '/o/slug-a/dashboard',
    );
    expect(
      await navigate('/o/slug-b/admin/parameters', {
        organizationId: 'org-b',
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-b/dashboard');
  });

  it('does not widen the settings exception to deeper admin paths', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings/advanced', {
        permissions: ['backoffice.git.write'],
      }),
    ).toBe('/o/slug-a/dashboard');
  });

  it('sends a person without any Backoffice permission away from settings', async () => {
    expect(await navigate('/o/slug-a/admin/settings')).toBe('/o/slug-a/dashboard');
  });

  it('denies a platform session without organization context', async () => {
    const platform: Account = {
      organizationId: null,
      permissions: ['users.users.write', 'backoffice.settings.write'],
    };

    expect(await navigate('/admin/settings', platform)).toBe('/dashboard');
  });

  it('keeps the GitHub callback deep link while the session is still hydrating', async () => {
    expect(
      await navigate('/o/slug-a/admin/settings', {
        authenticated: false,
        permissions: [],
      }),
    ).toBe('/o/slug-a/admin/settings');
  });
});
