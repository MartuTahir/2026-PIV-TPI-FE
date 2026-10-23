import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { I18nPort } from '../i18n';
import { TokenStoreService } from '../services/token-store.service';
import { ToastService } from '../services/toast.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (tokenStore.isAuthenticated()) return true;
  // `reason` makes the login page explain why the visitor lands there (see REASON_KEYS).
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url, reason: 'not-authenticated' },
  });
};

export const guestGuard: CanActivateFn = () => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (!tokenStore.isAuthenticated()) return true;
  // Only explain a redirect the person caused by navigating inside the app (a link, the back
  // button). On a first load there is no earlier navigation: it is someone opening the site, and
  // the root path reaches this guard through its redirect to /login.
  if (router.currentNavigation()?.previousNavigation) {
    // Optional: without the i18n layer the toast is skipped and the redirect still happens.
    const message = inject(I18nPort, { optional: true })?.t('auth.session.alreadySignedIn');
    if (message) inject(ToastService).info(message);
  }
  return router.createUrlTree(['/dashboard']);
};
