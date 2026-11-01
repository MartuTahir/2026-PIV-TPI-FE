import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { I18nPort } from '../i18n';
import { ToastService } from '../services/toast.service';
import { TokenStoreService } from '../services/token-store.service';
import { announceGate } from './gates.guard';

/**
 * The platform console does not run `gatesGuard` (it has no onboarding screen to send people to),
 * but a platform account can still owe the terms: the recovered ADMIN never accepted any version
 * (DEC-T08). Without this it would open the console and meet the backend's `terms-pending` on
 * every call. Only the terms gate is applied here; the rest is left to the backend.
 */
export const platformTermsGuard: CanActivateFn = () => {
  const tokenStore = inject(TokenStoreService);
  if (!tokenStore.termsReacceptanceRequired()) return true;
  announceGate('/accept-terms', inject(ToastService), inject(I18nPort, { optional: true }));
  return inject(Router).createUrlTree(['/platform', 'accept-terms']);
};
