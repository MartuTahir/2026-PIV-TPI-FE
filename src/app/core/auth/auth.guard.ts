import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { TokenStoreService } from '../services/token-store.service';

/**
 * Guard to prevent unauthenticated users from accessing protected routes.
 */
export const authGuard: CanActivateFn = () => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);

  if (tokenStore.isAuthenticated()) {
    return true;
  }

  return router.parseUrl('/login');
};
