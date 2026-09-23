import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { CohortMembershipService } from './cohort-membership.service';

/**
 * Route param carrying the Course Cohort identifier. Named `courseId` to
 * match the existing `courses.routes.ts` param, even though it identifies a
 * cohort rather than a course base.
 */
export const COHORT_ID_PARAM = 'courseId';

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
  const router = inject(Router);
  const logger = inject(LoggerService);

  const cohortId = route.paramMap.get(COHORT_ID_PARAM);
  if (!cohortId) {
    logger.warn('Cohort membership guard activated without a cohort id route param');
    return router.parseUrl(ACCESS_DENIED_PATH);
  }

  return membershipService.getMembership(cohortId).pipe(
    map(() => true),
    catchError((error: unknown): Observable<boolean | ReturnType<Router['parseUrl']>> => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 403) {
        logger.error('Failed to resolve cohort membership', error);
      }
      return of(router.parseUrl(ACCESS_DENIED_PATH));
    }),
  );
};
