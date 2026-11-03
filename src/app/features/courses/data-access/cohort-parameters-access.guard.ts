import { inject } from '@angular/core';
import { type CanActivateFn } from '@angular/router';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { cohortMembershipGuard } from './cohort-membership.guard';
import { cohortProfessorGuard } from './cohort-professor.guard';

export const cohortParametersMembershipGuard: CanActivateFn = (route, state) => {
  const isAdmin = inject(TokenStoreService).isAdmin();
  const targetsParameters = route.children.some(child => child.routeConfig?.path === 'parameters');

  // Only the streak-configuration deep link grants an admin access without cohort membership.
  if (isAdmin && targetsParameters) return true;
  return cohortMembershipGuard(route, state);
};

export const cohortParametersProfessorGuard: CanActivateFn = (route, state) => {
  if (inject(TokenStoreService).isAdmin()) return true;
  return cohortProfessorGuard(route, state);
};
