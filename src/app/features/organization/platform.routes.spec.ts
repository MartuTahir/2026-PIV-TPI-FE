import '@angular/compiler';

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '../../core/services/toast.service';
import { PermissionsService } from '../../core/services/permissions.service';
import { TokenStoreService } from '../../core/services/token-store.service';
import { UserCapabilitiesService } from '../../core/services/user-capabilities.service';

import { MainLayoutComponent } from '../../core/layout/main-layout/main-layout.component';
import { AdminAuditPageComponent } from '../admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component';
import { PlatformBasePacksPageComponent } from './pages/platform-base-packs-page/platform-base-packs-page.component';
import { PLATFORM_ROUTES } from './platform.routes';

describe('platform feature routes', () => {
  const root = PLATFORM_ROUTES.find(route => route.path === '');
  const rootChildren = root?.children ?? [];
  const shell = rootChildren.find(
    route => route.path === '' && route.component === MainLayoutComponent,
  );
  const pages = shell?.children ?? [];

  it('keeps the access-denied route and platform sign-in outside the authenticated layout', () => {
    expect(root?.canActivate).toBeDefined();
    expect(rootChildren.find(route => route.path === 'access-denied')?.canActivate).toBeDefined();
    expect(rootChildren.some(route => route.path === '' && route.loadChildren)).toBe(true);
  });

  it('mounts the organization directory, creation, detail, account access, and permissions screens', () => {
    expect(shell?.canActivate).toBeDefined();
    expect(shell?.canMatch).toBeDefined();
    expect(pages.map(route => route.path)).toEqual([
      'profile',
      'organizations/new',
      'organizations/:organizationId',
      'accounts/:accountId/access',
      'accounts',
      'permissions',
      'base-packs',
      'audit',
      '',
    ]);
    expect(pages.find(route => route.path === 'accounts/:accountId/access')?.data?.['scope']).toBe(
      'platform',
    );
    expect(pages.find(route => route.path === 'permissions')?.data?.['scope']).toBe('platform');
  });

  it('exposes the base packs screen to platform access readers', async () => {
    const route = pages.find(candidate => candidate.path === 'base-packs');

    expect(route?.canMatch).toBeDefined();
    expect(await route?.loadComponent?.()).toBe(PlatformBasePacksPageComponent);
  });

  it('exposes the reused global audit page to platform access readers', async () => {
    const route = pages.find(candidate => candidate.path === 'audit');

    expect(route?.canMatch).toBeDefined();
    expect(await route?.loadComponent?.()).toBe(AdminAuditPageComponent);
  });
});

describe('platform console with the terms owed', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sends the account to the terms before the capability checks can deny the console', async () => {
    const root = PLATFORM_ROUTES.find(route => route.path === '');
    const shell = (root?.children ?? []).find(
      route => route.path === '' && route.component === MainLayoutComponent,
    );
    if (!shell) throw new Error('The platform console shell is missing');
    @Component({ template: '' })
    class StubPage {}
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'platform',
            children: [
              { path: 'access-denied', component: StubPage },
              { ...shell, component: StubPage },
              { path: 'accept-terms', component: StubPage },
            ],
          },
        ]),
        {
          provide: TokenStoreService,
          useValue: {
            isAuthenticated: (): boolean => true,
            organizationSlug: (): null => null,
            organizationId: (): null => null,
            termsReacceptanceRequired: (): boolean => true,
          },
        },
        { provide: ToastService, useValue: { toasts: (): unknown[] => [], info: vi.fn() } },
        // The backend refuses the snapshot while the terms are owed: every capability is denied.
        { provide: PermissionsService, useValue: { can: (): boolean => false } },
        {
          provide: UserCapabilitiesService,
          useValue: {
            state: (): string => 'error',
            ensureLoaded: (): Observable<string> => of('error'),
          },
        },
      ],
    });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/platform');

    expect(router.url).toBe('/platform/accept-terms');

    await router.navigateByUrl('/platform/accept-terms');

    expect(router.url).toBe('/platform/accept-terms');
  });
});
