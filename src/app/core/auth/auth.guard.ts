import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';

import { environment } from '../../../environments/environment';

import { AuthService } from './auth.service';

/**
 * Guard to prevent unauthenticated users from accessing protected routes.
 *
 * In development it lets every route through, so the practical workspace can be
 * opened from the dev launcher without a real session. In production it keeps
 * requiring an authenticated session.
 */
export const authGuard: CanActivateFn = () => {
  if (!environment.production) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  return router.parseUrl('/login');
};
