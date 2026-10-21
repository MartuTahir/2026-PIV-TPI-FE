import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { organizationLoginTree, stripOrganizationRoutePrefix } from './organization-route.util';

describe('stripOrganizationRoutePrefix', () => {
  it('removes the organization slug and URL suffix before matching a feature route', () => {
    expect(stripOrganizationRoutePrefix('/o/tup/admin/users?sort=name#top')).toBe('/admin/users');
    expect(stripOrganizationRoutePrefix('/o/tup')).toBe('/');
  });

  it('keeps platform and unscoped routes intact', () => {
    expect(stripOrganizationRoutePrefix('/platform/accounts')).toBe('/platform/accounts');
    expect(stripOrganizationRoutePrefix('/admin/users')).toBe('/admin/users');
  });
});

describe('organizationLoginTree', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => TestBed.resetTestingModule());

  it('keeps the organization slug, query, and token fragment in the login return path', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(
      router,
      '/o/tup/activate?campaign=fall#activation-token',
      'tup',
      'session-closed',
    );

    const parsed = router.parseUrl(router.serializeUrl(tree));
    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'o',
      'tup',
      'login',
    ]);
    expect(parsed.queryParams['campaign']).toBe('fall');
    expect(parsed.queryParams['reason']).toBe('session-closed');
    expect(parsed.queryParams['returnUrl']).toBe('/o/tup/activate?campaign=fall#activation-token');
    expect(parsed.fragment).toBe('activation-token');
  });

  it('routes platform sessions to platform login and keeps the full return URL', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(router, '/platform?next=users#section', null);
    const parsed = router.parseUrl(router.serializeUrl(tree));

    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'platform',
      'login',
    ]);
    expect(parsed.queryParams['next']).toBe('users');
    expect(parsed.queryParams['returnUrl']).toBe('/platform?next=users#section');
    expect(parsed.fragment).toBe('section');
  });

  it('falls back to the existing root login when the active organization is unknown', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(router, '/o/missing/reset?token=x#secret', null);
    const parsed = router.parseUrl(router.serializeUrl(tree));

    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'login',
    ]);
    expect(parsed.queryParams['token']).toBe('x');
    expect(parsed.queryParams['returnUrl']).toBeUndefined();
    expect(parsed.fragment).toBe('secret');
  });
});
