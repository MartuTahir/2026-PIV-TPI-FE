import { Router } from '@angular/router';

import { safeReturnUrl } from '../utils/safe-return-url';

/** Returns the active auth namespace, including the browser path before router startup. */
export function isPlatformNamespace(router: Pick<Router, 'url'> | null): boolean {
  return currentPath(router).startsWith('/platform');
}

/** Builds an auth URL inside the active organization or platform route tree. */
export function authScopedPath(router: Pick<Router, 'url'>, path: string): string {
  const cleanPath = path.replace(/^\/+/, '');
  const scope = authScopeBase(router);
  return scope ? `${scope}/${cleanPath}` : `/${cleanPath}`;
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
  if (path.startsWith('/platform')) return '/platform';
  const organization = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  return organization?.[0]?.replace(/\/$/, '') ?? '';
}

function currentPath(router: Pick<Router, 'url'> | null): string {
  const routedPath = router?.url?.split(/[?#]/, 1)[0] ?? '';
  if (routedPath && routedPath !== '/') return routedPath;
  return typeof location === 'undefined' ? routedPath : location.pathname;
}
