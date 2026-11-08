import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';

import {
  isOrganizationBrandedScreen,
  organizationLoginTree,
  stripOrganizationRoutePrefix,
  withoutOrganizationPrefix,
} from './organization-route.util';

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

describe('isOrganizationBrandedScreen', () => {
  it('is true for sign-in, its steps, registration and invitations, inside an organization', () => {
    for (const screen of [
      'login',
      'verify-code',
      'forgot-password',
      'staff-invitation',
      'invitation',
      'invitation/register',
      'invitation/verify',
      'invitation/redeem',
    ]) {
      expect(isOrganizationBrandedScreen(`/o/tup/${screen}`), screen).toBe(true);
    }
  });

  it('is true for the public links that recover or activate an account', () => {
    expect(isOrganizationBrandedScreen('/o/tup/resend-activation')).toBe(true);
    expect(isOrganizationBrandedScreen('/o/tup/activate?token=abc')).toBe(true);
    expect(isOrganizationBrandedScreen('/o/tup/reset#token=abc')).toBe(true);
  });

  it('ignores the query, the fragment and the platform namespace', () => {
    expect(isOrganizationBrandedScreen('/o/tup/login?returnUrl=%2Fo%2Ftup%2Fdashboard')).toBe(true);
    expect(isOrganizationBrandedScreen('/o/tup/invitation#token=abc')).toBe(true);
    expect(isOrganizationBrandedScreen('/platform/login')).toBe(true);
    expect(isOrganizationBrandedScreen('/login')).toBe(true);
  });

  it('is false for the rest of the app, including the screens that need a session', () => {
    for (const url of [
      '/',
      '/o/tup',
      '/o/tup/dashboard',
      '/o/tup/admin/settings',
      '/o/tup/accept-terms',
      '/o/tup/change-password',
      '/o/tup/account-pending',
      '/o/tup/secondary-email',
      '/o/tup/not-a-screen',
    ]) {
      expect(isOrganizationBrandedScreen(url), url).toBe(false);
    }
  });

  it('does not take a screen name that only starts like a branded one', () => {
    expect(isOrganizationBrandedScreen('/o/tup/login-history')).toBe(false);
    expect(isOrganizationBrandedScreen('/o/tup/invitations')).toBe(false);
  });

  it('does not take the organization slug for a screen name', () => {
    expect(isOrganizationBrandedScreen('/o/login/dashboard')).toBe(false);
  });
});

describe('withoutOrganizationPrefix', () => {
  it('drops the organization segment and keeps the path, the query and the fragment', () => {
    expect(withoutOrganizationPrefix('/o/tup/roadmap/play/c1/u1?unit=u2#npc')).toBe(
      '/roadmap/play/c1/u1?unit=u2#npc',
    );
    expect(withoutOrganizationPrefix('/o/tup?x=1')).toBe('?x=1');
  });

  it('leaves an unscoped URL as it is', () => {
    expect(withoutOrganizationPrefix('/roadmap/play/c1?unit=u2')).toBe('/roadmap/play/c1?unit=u2');
    expect(withoutOrganizationPrefix('/organizations/tup')).toBe('/organizations/tup');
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

  it('keeps the organization from the entry URL when no session slug is available', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(router, '/o/missing/reset?token=x#secret', null);
    const parsed = router.parseUrl(router.serializeUrl(tree));

    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'o',
      'missing',
      'login',
    ]);
    expect(parsed.queryParams['token']).toBe('x');
    expect(parsed.queryParams['returnUrl']).toBe('/o/missing/reset?token=x#secret');
    expect(parsed.fragment).toBe('secret');
  });

  it('routes an unscoped entry to platform login with its return destination', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(router, '/dashboard?tab=users#list', null);
    const parsed = router.parseUrl(router.serializeUrl(tree));

    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'platform',
      'login',
    ]);
    expect(parsed.queryParams['returnUrl']).toBe('/dashboard?tab=users#list');
    expect(parsed.queryParams['tab']).toBe('users');
    expect(parsed.fragment).toBe('list');
  });

  it('uses the organization in a root login returnUrl', () => {
    const router = TestBed.inject(Router);
    const tree = organizationLoginTree(router, '/login?returnUrl=%2Fo%2Ftup%2Fdashboard', null);
    const parsed = router.parseUrl(router.serializeUrl(tree));

    expect(parsed.root.children['primary']?.segments.map(segment => segment.path)).toEqual([
      'o',
      'tup',
      'login',
    ]);
    expect(parsed.queryParams['returnUrl']).toBe('/o/tup/dashboard');
  });
});
