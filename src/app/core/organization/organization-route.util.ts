import type { Router, UrlTree } from '@angular/router';

import { gateReturnUrl } from '../auth/auth-navigation.util';
import { organizationSegmentFromPath, organizationSlugFromUrl } from './organization-slug.util';

/** Returns the active organization URL prefix without its query or fragment. */
export function organizationPathPrefix(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  const segment = organizationSegmentFromPath(path);
  return segment ? `/o/${segment}` : '';
}

/** Whether the current URL belongs to the platform namespace. */
export function isPlatformRoute(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  return path === '/platform' || path.startsWith('/platform/');
}

/**
 * First path segment of the screens where the organization colour always shows, whatever accent
 * the person chose: sign-in and its steps, registration and invitations, and the public links
 * that recover or activate an account.
 */
const ORGANIZATION_BRANDED_SCREENS: ReadonlySet<string> = new Set([
  'login',
  'verify-code',
  'forgot-password',
  'staff-invitation',
  'invitation',
  'resend-activation',
  'activate',
  'reset',
]);

/**
 * Whether a URL is one of the sign-in, registration or account-recovery screens. They are always
 * drawn in the organization colour, even when the person has a colour of their own.
 */
export function isOrganizationBrandedScreen(url: string): boolean {
  const path = withoutOrganizationPrefix(url.split(/[?#]/, 1)[0] ?? '/');
  const segment = path.replace(/^\/platform(?=\/|$)/, '').split('/')[1] ?? '';
  return ORGANIZATION_BRANDED_SCREENS.has(segment);
}

/** Adds the organization prefix to a feature path when the active route is scoped. */
export function scopeOrganizationPath(prefix: string, path: string): string {
  if (!prefix || path === prefix || path.startsWith(`${prefix}/`)) return path;
  return `${prefix}${path}`;
}

/**
 * Removes the organization segment (`/o/:slug`) of a URL and keeps the rest of it, query and
 * fragment included; an unscoped URL comes back as it is.
 */
export function withoutOrganizationPrefix(url: string): string {
  return url.replace(/^\/o\/[^/?#]+(?=[/?#]|$)/, '');
}

/** Removes the active organization segment before comparing a scoped route with feature paths. */
export function stripOrganizationRoutePrefix(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  return withoutOrganizationPrefix(path) || '/';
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
