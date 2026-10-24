import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { authScopedPath } from '../auth/auth-navigation.util';
import { TokenStoreService } from '../services/token-store.service';

/**
 * Client-side shortcut for the backend gates (§2 of the handoff, + TERMS).
 * The token claims (est/pwd/onb/termsReacceptanceRequired) only reflect the
 * state as of the last login, so this only prevents an obviously-pointless
 * navigation — the backend is what actually enforces it on every call (the
 * interceptor redirects on a `terms-pending` 403 at any time, scenario 6).
 */
export const gatesGuard: CanActivateFn = () => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const attemptedUrl = navigation?.finalUrl ?? navigation?.initialUrl;
  const routeRouter = {
    url: attemptedUrl ? router.serializeUrl(attemptedUrl) : router.url,
  };

  if (!tokenStore.isAuthenticated()) {
    return router.parseUrl(authScopedPath(routeRouter, 'login'));
  }
  if (tokenStore.accountStatus() !== 'ACTIVE') {
    return router.parseUrl(authScopedPath(routeRouter, 'account-pending'));
  }
  if (tokenStore.mustChangePassword()) {
    return router.parseUrl(authScopedPath(routeRouter, 'change-password'));
  }
  // TERMS before ONBOARDING (DEC-T01: first acceptance is always blocking,
  // with no exception) - nobody sees the welcome tour before deciding on
  // the terms, bootstrap ADMIN included. PASSWORD stays first: it is a
  // security concern, not a legal one, and the one-time bootstrap password
  // must be changed before anything else regardless of terms state.
  if (tokenStore.termsReacceptanceRequired()) {
    return router.parseUrl(authScopedPath(routeRouter, 'accept-terms'));
  }
  if (tokenStore.onboardingPending()) {
    return router.parseUrl(authScopedPath(routeRouter, 'onboarding'));
  }
  return true;
};
