import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { CohortContextFacade } from './cohort-context.facade';
import { CohortMembershipService } from './cohort-membership.service';
import { errorStatus } from './http-error.utils';

/** Route param carrying the Course Cohort identifier. */
export const COHORT_ID_PARAM = 'cohortId';

/** Path of the page shown when the user does not belong to a Course Cohort. */
export const ACCESS_DENIED_PATH = '/courses/access-denied';

/**
 * Resolves the authenticated user's membership for the cohort route param
 * before activating a cohort-scoped route. This guard only controls
 * navigation; the backend enforces the actual authorization independently
 * on every request, so it must never be treated as the security boundary.
 */
export const cohortMembershipGuard: CanActivateFn = route => {
  const membershipService = inject(CohortMembershipService);
  const cohortFacade = inject(CohortContextFacade);
  const router = inject(Router);
  const logger = inject(LoggerService);

  const cohortId = route.paramMap.get(COHORT_ID_PARAM);
  if (!cohortId) {
    logger.warn('Cohort membership guard activated without a cohort id route param');
    return router.parseUrl(ACCESS_DENIED_PATH);
  }

  return membershipService.getMembership(cohortId).pipe(
    map(membership => {
      cohortFacade.setMembership(membership);
      cohortFacade.loadCohort(cohortId);
      return true;
    }),
    catchError((error: unknown): Observable<boolean | ReturnType<Router['parseUrl']>> => {
      const status = errorStatus(error);
      if (status === 403 || status === 404) {
        return of(router.parseUrl(ACCESS_DENIED_PATH));
      }
      // A server or network failure is not a missing permission: open the cohort so its layout
      // explains the failure and offers a retry instead of claiming access is denied.
      logger.error('Failed to resolve cohort membership', error);
      cohortFacade.loadCohort(cohortId);
      return of(true);
    }),
  );
};
