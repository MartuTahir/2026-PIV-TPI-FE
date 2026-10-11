import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { TokenStoreService } from '../../../core/services/token-store.service';

/**
 * Route guard enforcing BR-01: Only PROFESSOR or ADMIN roles can access
 * the moderation appeals review inbox.
 */
export const professorAppealGuard: CanActivateFn = () => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);

  const roles = tokenStore.roles();
  const isAuthorized = roles.includes('PROFESSOR') || roles.includes('ADMIN');

  if (isAuthorized) {
    return true;
  }

  return router.createUrlTree(['/courses/access-denied']);
};
