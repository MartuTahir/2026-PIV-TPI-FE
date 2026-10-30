import '@angular/compiler';

import { describe, expect, it } from 'vitest';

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
