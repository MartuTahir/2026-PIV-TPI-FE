import { inject } from '@angular/core';
import { type CanActivateFn } from '@angular/router';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { COHORT_ID_PARAM, cohortMembershipGuard } from './cohort-membership.guard';
import { cohortProfessorGuard } from './cohort-professor.guard';

export const cohortParametersMembershipGuard: CanActivateFn = (route, state) => {
  const isAdmin = inject(TokenStoreService).isAdmin();
  const targetsParameters =
    route.routeConfig?.path === 'parameters' ||
    route.children.some(child => child.routeConfig?.path === 'parameters');

  // Only the streak-configuration deep link grants an admin access without cohort membership.
  if (isAdmin && targetsParameters) return true;
  const cohortRoute = route.pathFromRoot?.find(snapshot => snapshot.paramMap.get(COHORT_ID_PARAM));
  return cohortMembershipGuard(cohortRoute ?? route, state);
};

export const cohortParametersProfessorGuard: CanActivateFn = (route, state) => {
  if (inject(TokenStoreService).isAdmin()) return true;
  return cohortProfessorGuard(route, state);
};
