import { Router } from '@angular/router';

import { safeReturnUrl } from '../utils/safe-return-url';

const ROOT_PLATFORM_PATHS: ReadonlySet<string> = new Set([
  '/login',
  '/verify-code',
  '/forgot-password',
  '/resend-activation',
  '/account-pending',
  '/change-password',
  '/accept-terms',
]);

/** Returns the active auth namespace, including the browser path before router startup. */
export function isPlatformNamespace(router: Pick<Router, 'url'> | null): boolean {
  const url = currentUrl(router);
  const path = url.split(/[?#]/, 1)[0] ?? '';
  if (path.startsWith('/platform')) return true;

  if (!ROOT_PLATFORM_PATHS.has(path)) return false;

  const query = url.split('?', 2)[1]?.split('#', 1)[0] ?? '';
  const returnUrl = new URLSearchParams(query).get('returnUrl');
  return !organizationSlugFromUrl(returnUrl ?? '');
}

/** Builds an auth URL inside the active organization or platform route tree. */
export function authScopedPath(router: Pick<Router, 'url'>, path: string): string {
  const cleanPath = path.replace(/^\/+/, '');
  const scope = authScopeBase(router);
  return scope ? `${scope}/${cleanPath}` : `/${cleanPath}`;
}

/** The session claims that decide where a signed-out person lands. */
export interface SignOutSession {
  organizationId?(): string | null | undefined;
  organizationSlug?(): string | null;
}

/**
 * The login a person returns to after signing out. The URL namespace wins (`/o/<slug>` or
 * `/platform`); on a URL with no slug (`/profile`) the session's organization slug stands in, so an
 * organization member never lands on the platform login. Read it before the session is cleared.
 */
export function signOutLoginPath(router: Pick<Router, 'url'>, session: SignOutSession): string {
  const scope = authScopeBase(router);
  if (scope) return `${scope}/login`;
  const slug = session.organizationSlug?.();
  if (slug) return `/o/${encodeURIComponent(slug)}/login`;
  return session.organizationId?.() === null ? '/platform/login' : '/login';
}

/** Returns the appropriate landing page when an auth flow has no saved destination. */
export function defaultAuthenticatedPath(router: Pick<Router, 'url'>): string {
  if (isPlatformNamespace(router)) return '/platform';
  const scope = authScopeBase(router);
  return scope ? `${scope}/dashboard` : '/dashboard';
}

/** Public steps of the sign-in flow: they are never a place to come back to after a gate. */
const AUTH_FLOW_STEPS: ReadonlySet<string> = new Set(['login', 'verify-code']);

/**
 * The `returnUrl` a gate redirect (change password, terms, onboarding) should carry: the page the
 * person was trying to reach, or `undefined` when that page is a sign-in step such as
 * `/platform/verify-code`, which would only send them back into a finished login.
 */
export function gateReturnUrl(url: string): string | undefined {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  const lastSegment = path.split('/').filter(Boolean).pop() ?? '';
  return AUTH_FLOW_STEPS.has(lastSegment) ? undefined : url;
}

/** Keeps a return destination in the platform namespace after a platform sign-in. */
export function safeAuthReturnUrl(
  router: Pick<Router, 'url'>,
  candidate: string | null | undefined,
): string | null {
  const safe = safeReturnUrl(candidate ?? null);
  if (!safe) return null;
  const path = safe.split(/[?#]/, 1)[0] ?? '';
  const scope = authScopeBase(router);
  if (scope === '/platform') {
    return path === '/platform' || path.startsWith('/platform/') ? safe : null;
  }
  if (scope.startsWith('/o/')) {
    return path === scope || path.startsWith(`${scope}/`) ? safe : null;
  }
  return safe;
}

function authScopeBase(router: Pick<Router, 'url'>): string {
  const path = currentPath(router);
  if (isPlatformNamespace(router)) return '/platform';
  const organization = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  if (organization?.[1]) return `/o/${organization[1]}`;
  const returnUrlOrganization = organizationSlugFromUrl(currentUrl(router));
  return returnUrlOrganization ? `/o/${returnUrlOrganization}` : '';
}

function currentPath(router: Pick<Router, 'url'> | null): string {
  return currentUrl(router).split(/[?#]/, 1)[0] ?? '';
}

function currentUrl(router: Pick<Router, 'url'> | null): string {
  const routedUrl = router?.url ?? '';
  if (routedUrl && routedUrl !== '/') return routedUrl;
  if (typeof location === 'undefined') return routedUrl;
  return `${location.pathname}${location.search}${location.hash}`;
}

function organizationSlugFromUrl(url: string): string | null {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  const match = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  if (match?.[1]) return match[1];

  const query = url.split('?', 2)[1]?.split('#', 1)[0] ?? '';
  const returnUrl = new URLSearchParams(query).get('returnUrl');
  const returnPath = returnUrl?.split(/[?#]/, 1)[0] ?? '';
  return /^\/o\/([^/]+)(?:\/|$)/.exec(returnPath)?.[1] ?? null;
}
