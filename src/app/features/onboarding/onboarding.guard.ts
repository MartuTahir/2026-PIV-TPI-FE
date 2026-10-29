import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { defaultAuthenticatedPath } from '../../core/auth/auth-navigation.util';
import { TokenStoreService } from '../../core/services/token-store.service';

/**
 * The onboarding flow is a one-way door: once the backend cleared first_login
 * (tour done + at least one provider link), nobody comes back to these
 * screens. Claims are null on a hard reload until `/me` answers, so an unknown
 * state is allowed through and the backend stays the real gate.
 *
 * The OAuth return (`/onboarding/github/callback`) is exempt: it is a one-shot
 * exchange, not a screen, and a completed account re-linking a provider from
 * the profile may still come back through this path.
 */
export const onboardingGuard: CanActivateFn = (_route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);

  if (state.url.startsWith('/onboarding/github/callback')) return true;
  if (tokenStore.claims() !== null && !tokenStore.onboardingPending()) {
    return router.parseUrl(defaultAuthenticatedPath({ url: state.url || router.url }));
  }
  return true;
};
