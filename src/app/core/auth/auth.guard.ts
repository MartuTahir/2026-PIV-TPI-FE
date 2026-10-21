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
  if (!slug && !sessionSlug && !router.url.startsWith('/platform')) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  return organizationLoginTree(router, state.url, slug ?? sessionSlug ?? null);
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
