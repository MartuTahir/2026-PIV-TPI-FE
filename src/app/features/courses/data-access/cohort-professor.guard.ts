import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';

import { CohortContextFacade } from './cohort-context.facade';
import { ACCESS_DENIED_PATH, COHORT_ID_PARAM } from './cohort-membership.guard';
import { CohortMembershipService } from './cohort-membership.service';

const ALLOWED_PROFESSOR_ROLES = new Set(['GESTOR', 'PROFESSOR', 'PROFESSOR_READ_ONLY']);

/**
 * Lets into the professor cohort layout only members whose cohort role is a
 * teaching one, and hydrates the layout context with that membership. Runs
 * after cohortMembershipGuard and reuses its cached membership, so it adds no
 * extra request. Like that guard, it only controls navigation: the backend
 * enforces authorization on every request.
 */
export const cohortProfessorGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
): Observable<boolean | UrlTree> | UrlTree => {
  const router = inject(Router);
  const membershipService = inject(CohortMembershipService);
  const cohortFacade = inject(CohortContextFacade);

  const cohortId = route.paramMap.get(COHORT_ID_PARAM);
  if (!cohortId) {
    return router.parseUrl(ACCESS_DENIED_PATH);
  }

  return membershipService.getMembership(cohortId).pipe(
    map(membership => {
      if (!ALLOWED_PROFESSOR_ROLES.has(membership.role) || !membership.canRead) {
        return router.parseUrl('/courses');
      }
      cohortFacade.setMembership(membership);
      cohortFacade.loadCohort(cohortId);
      return true;
    }),
    catchError(() => of(router.parseUrl(ACCESS_DENIED_PATH))),
  );
};
