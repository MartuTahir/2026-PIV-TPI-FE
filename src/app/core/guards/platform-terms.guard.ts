import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { I18nPort } from '../i18n';
import { ToastService } from '../services/toast.service';
import { TokenStoreService } from '../services/token-store.service';
import { announceGate } from './gates.guard';

/**
 * The platform console does not run `gatesGuard` (it has no onboarding screen to send people to),
 * but a platform account can still owe the terms: the recovered ADMIN never accepted any version
 * (DEC-T08). Declared as CanMatchFn on the console shell on purpose: the router evaluates it during
 * recognition, before the `canMatch` capability checks of the pages below it. Those checks read
 * `/me/capabilities`, which the backend refuses while the terms are owed, and would otherwise send
 * the person to access-denied before any `canActivate` could send them to the terms. Only the
 * terms gate is applied here; the rest is left to the backend.
 */
export const platformTermsGuard: CanMatchFn = (_route, segments) => {
  const tokenStore = inject(TokenStoreService);
  if (!tokenStore.termsReacceptanceRequired()) return true;
  // The terms screen is a sibling of the console shell: let it fall through to its own route
  // instead of redirecting to itself forever.
  if (segments[0]?.path === 'accept-terms') return true;
  announceGate('/accept-terms', inject(ToastService), inject(I18nPort, { optional: true }));
  return inject(Router).createUrlTree(['/platform', 'accept-terms']);
};
