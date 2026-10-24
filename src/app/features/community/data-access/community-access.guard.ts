import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';

import { Observable, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { CommunityContextLoader } from './community-context.loader';

export const COMMUNITY_COHORT_ID_PARAM = 'cohortId';

/**
 * Validates contextual access to the cohort community by resolving the user's role and permissions
 * via GET /api/community/cohorts/{cohortId}/me.
 *
 * Redirects to the access-denied view on HTTP 403.
 */
export const communityAccessGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
): Observable<boolean | UrlTree> => {
  const router = inject(Router);
  const logger = inject(LoggerService);

  const cohortId =
    route.paramMap.get(COMMUNITY_COHORT_ID_PARAM) ??
    route.parent?.paramMap.get(COMMUNITY_COHORT_ID_PARAM);

  if (!cohortId) {
    logger.warn('Community access guard activated without a cohortId param');
    return of(router.parseUrl('/courses'));
  }

  return inject(CommunityContextLoader).load(cohortId, route.queryParamMap.get('foro'));
};
