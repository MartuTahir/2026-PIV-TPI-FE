import type { Router, UrlTree } from '@angular/router';

import { gateReturnUrl } from '../auth/auth-navigation.util';

/** Returns the active organization URL prefix without its query or fragment. */
export function organizationPathPrefix(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  const match = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  return match ? `/o/${match[1]}` : '';
}

/** Whether the current URL belongs to the platform namespace. */
export function isPlatformRoute(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  return path === '/platform' || path.startsWith('/platform/');
}

/** Adds the organization prefix to a feature path when the active route is scoped. */
export function scopeOrganizationPath(prefix: string, path: string): string {
  if (!prefix || path === prefix || path.startsWith(`${prefix}/`)) return path;
  return `${prefix}${path}`;
}

/** Removes the active organization segment before comparing a scoped route with feature paths. */
export function stripOrganizationRoutePrefix(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  return path.replace(/^\/o\/[^/]+(?=\/|$)/, '') || '/';
}

/** Builds a same-organization login redirect while retaining the full original URL. */
export function organizationLoginTree(
  router: Router,
  currentUrl: string,
  slug: string | null,
  reason?: string,
): UrlTree {
  const resolvedUrl = initialUrl(currentUrl);
  const parsed = router.parseUrl(resolvedUrl);
  const organizationSlug = slug ?? organizationSlugFromUrl(resolvedUrl);
  const target =
    organizationSlug && !isPlatformRoute(resolvedUrl)
      ? ['/o', organizationSlug, 'login']
      : ['/platform', 'login'];
  const returnUrl = gateReturnUrl(resolvedUrl);
  const queryParams = {
    ...parsed.queryParams,
    ...(reason ? { reason } : {}),
    ...(returnUrl ? { returnUrl } : {}),
  };

  return router.createUrlTree(target, {
    queryParams,
    fragment: parsed.fragment ?? undefined,
  });
}

function initialUrl(url: string): string {
  if (url && url !== '/') return url;
  if (typeof location === 'undefined') return url || '/';
  return `${location.pathname}${location.search}${location.hash}`;
}

function organizationSlugFromUrl(url: string): string | null {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  const pathMatch = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  if (pathMatch?.[1]) return decodeSlug(pathMatch[1]);

  const query = url.split('?', 2)[1]?.split('#', 1)[0] ?? '';
  const returnUrl = new URLSearchParams(query).get('returnUrl');
  const returnPath = returnUrl?.split(/[?#]/, 1)[0] ?? '';
  const returnMatch = /^\/o\/([^/]+)(?:\/|$)/.exec(returnPath);
  return returnMatch?.[1] ? decodeSlug(returnMatch[1]) : null;
}

function decodeSlug(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
