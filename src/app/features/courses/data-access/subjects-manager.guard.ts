import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { TokenStoreService } from '../../../core/services/token-store.service';

/** Where the subjects screen lives inside the courses feature. */
export const SUBJECTS_PATH = '/courses/subjects';

/**
 * Lets into the subjects screen only a platform GESTOR, the role the backend accepts to create,
 * edit and deactivate subjects. ADMIN is left out on purpose: in the courses feature an admin only
 * reads. A cohort-level manager is not enough either, since the subject belongs to the institution.
 * Anyone else goes back to the course list. It only controls navigation: the backend still checks
 * every request.
 */
export const subjectsManagerGuard: CanMatchFn = () => {
  const tokenStore = inject(TokenStoreService);
  // An anonymous visitor lacks a session, not the role: the shell's auth guard handles it.
  if (!tokenStore.isAuthenticated()) return true;
  return tokenStore.hasAnyRole(['GESTOR']) ? true : inject(Router).createUrlTree(['/courses']);
};
