import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { defaultIfEmpty, map } from 'rxjs';

import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { Capability, PermissionsService } from '../services/permissions.service';
import { TokenStoreService } from '../services/token-store.service';

/**
 * The capability each guard created here enforces, so the route-coverage spec can inspect the
 * exported route arrays without calling the guards. A `WeakMap` keeps the guard function itself
 * unchanged (the router only needs a callable) and does not leak: the guard lives in its route.
 */
const PERMISSION_GUARDS = new WeakMap<CanMatchFn, Capability>();

/** The capability a `canMatch` guard enforces, or `null` when it was not built by `permissionGuard`. */
export function permissionGuardCapability(guard: unknown): Capability | null {
  if (typeof guard !== 'function') return null;
  return PERMISSION_GUARDS.get(guard as CanMatchFn) ?? null;
}

/**
 * Route-level half of the same policy the templates read. Declared as
 * CanMatchFn on purpose: the router then rejects the route before resolving
 * its loadComponent, so a lazy chunk the person may not open is never
 * downloaded. Returning a UrlTree still redirects — CanMatchFn and
 * CanActivateFn share GuardResult — so this does not fall through to the
 * wildcard 404.
 */
export function permissionGuard(capability: Capability, redirectTo = '/dashboard'): CanMatchFn {
  const guard: CanMatchFn = () => {
    const permissions = inject(PermissionsService);
    const tokenStore = inject(TokenStoreService);
    const router = inject(Router);
    const capabilities = inject(UserCapabilitiesService);

    /**
     * An anonymous visitor is not missing a CAPABILITY, they are missing a
     * SESSION, and the two need different answers. Rejecting here during
     * recognition abandons the requested navigation, so the shell's authGuard
     * — a canActivate, evaluated later — never sees the original URL and the
     * login redirect loses the deep link. Matching hands it the decision.
     *
     * The lazy chunk is still not downloaded: loadComponent is resolved after
     * the activation guards, so the parent's canActivate rejects first.
     */
    if (!tokenStore.isAuthenticated()) return true;

    const result = (): true | ReturnType<Router['createUrlTree']> => {
      // The session can end WHILE the snapshot is being fetched: a 401 on GET /me/capabilities
      // makes the interceptor clear it. That is not a missing capability, and denying it here
      // would race the interceptor's login redirect with a /dashboard one. The parent authGuard
      // is the one that answers a lost session, with the requested URL as its returnUrl.
      if (!tokenStore.isAuthenticated()) return true;
      if (permissions.can(capability)) return true;
      const navigation = router.currentNavigation();
      const attempted = navigation?.finalUrl ?? navigation?.initialUrl;
      const attemptedUrl = attempted ? router.serializeUrl(attempted) : '';
      const attemptedSegments =
        router.parseUrl(attemptedUrl).root.children['primary']?.segments ?? [];
      const organizationSlug =
        attemptedSegments[0]?.path === 'o' ? attemptedSegments[1]?.path : undefined;
      const target =
        redirectTo === '/dashboard' && organizationSlug
          ? ['/o', organizationSlug, 'dashboard']
          : [redirectTo];
      return router.createUrlTree(target, {
        queryParams:
          redirectTo === '/platform/access-denied' && attempted ? { returnUrl: attemptedUrl } : {},
      });
    };
    if (capabilities.state() !== 'loading') return result();
    // A load that ends without a value must still answer: an empty guard makes the router throw
    // EmptyError and leaves a blank page, so it counts as an unknown snapshot and takes the denial path.
    return capabilities.ensureLoaded().pipe(defaultIfEmpty('error' as const), map(result));
  };
  PERMISSION_GUARDS.set(guard, capability);
  return guard;
}
