import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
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

  if (!tokenStore.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }
  if (tokenStore.accountStatus() !== 'ACTIVE') {
    return router.createUrlTree(['/account-pending']);
  }
  if (tokenStore.mustChangePassword()) {
    return router.createUrlTree(['/change-password']);
  }
  if (tokenStore.onboardingPending()) {
    return router.createUrlTree(['/onboarding']);
  }
  if (tokenStore.termsReacceptanceRequired()) {
    return router.createUrlTree(['/accept-terms']);
  }
  return true;
};
