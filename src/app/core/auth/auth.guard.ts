import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { organizationLoginTree } from '../organization/organization-route.util';
import { TokenStoreService } from '../services/token-store.service';

export const authGuard: CanActivateFn = (route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (tokenStore.isAuthenticated()) return true;
  const slug = route.pathFromRoot
    ?.map(ancestor => ancestor.paramMap.get('slug'))
    .find((value): value is string => value !== null);
  const sessionSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  return organizationLoginTree(router, state.url, slug ?? sessionSlug ?? null);
};

/** Routes root auth entry points into the matching organization or platform namespace. */
export const rootAuthNamespaceGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const parsed = router.parseUrl(state.url);
  const segments = parsed.root.children['primary']?.segments.map(segment => segment.path) ?? [];
  if (segments[0] === 'o' || segments[0] === 'platform') return true;

  const returnUrl: unknown = parsed.queryParams['returnUrl'];
  const returnPath = typeof returnUrl === 'string' ? (returnUrl.split(/[?#]/, 1)[0] ?? '') : '';
  const match = /^\/o\/([^/]+)(?:\/|$)/.exec(returnPath);
  let organizationSlug: string | null = match?.[1] ?? null;
  if (organizationSlug) {
    try {
      organizationSlug = decodeURIComponent(organizationSlug);
    } catch {
      organizationSlug = null;
    }
  }

  return router.createUrlTree(
    organizationSlug ? ['/o', organizationSlug, ...segments] : ['/platform', ...segments],
    {
      queryParams: parsed.queryParams,
      fragment: parsed.fragment ?? undefined,
    },
  );
};

export const guestGuard: CanActivateFn = (route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (!tokenStore.isAuthenticated()) return true;
  const parsed = router.parseUrl(state.url || router.url);
  const urlOptions = {
    queryParams: parsed.queryParams,
    fragment: parsed.fragment ?? undefined,
  };
  const organizationId =
    typeof tokenStore.organizationId === 'function' ? tokenStore.organizationId() : undefined;
  if (organizationId === null) return router.createUrlTree(['/platform'], urlOptions);

  const sessionSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  const routeSlug = route.pathFromRoot
    ?.map(ancestor => ancestor.paramMap.get('slug'))
    .find((value): value is string => value !== null);
  const slug = sessionSlug ?? routeSlug;
  return slug
    ? router.createUrlTree(['/o', slug, 'dashboard'], urlOptions)
    : router.createUrlTree(['/dashboard'], urlOptions);
};

/** Keeps platform accounts in `/platform` and sends organization sessions to their own slug. */
export const platformGuard: CanActivateFn = (_route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  const parsed = router.parseUrl(state.url);
  if (!tokenStore.isAuthenticated()) return organizationLoginTree(router, state.url, null);

  const organizationSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  if (organizationSlug) {
    return router.createUrlTree(['/o', organizationSlug, 'dashboard'], {
      queryParams: parsed.queryParams,
      fragment: parsed.fragment ?? undefined,
    });
  }
  const organizationId =
    typeof tokenStore.organizationId === 'function' ? tokenStore.organizationId() : undefined;
  return organizationId === null
    ? true
    : router.createUrlTree(['/platform/login'], {
        queryParams: { ...parsed.queryParams, reason: 'session-closed', returnUrl: state.url },
        fragment: parsed.fragment ?? undefined,
      });
};
