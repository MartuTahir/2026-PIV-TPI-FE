import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';

import { LoggerService } from '../../../core/logger/logger.service';
import { CommunityService } from './community.service';
import { CommunityStore } from './community.store';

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
  const communityService = inject(CommunityService);
  const communityStore = inject(CommunityStore);
  const router = inject(Router);
  const logger = inject(LoggerService);

  const cohortId =
    route.paramMap.get(COMMUNITY_COHORT_ID_PARAM) ??
    route.parent?.paramMap.get(COMMUNITY_COHORT_ID_PARAM);

  if (!cohortId) {
    logger.warn('Community access guard activated without a cohortId param');
    return of(router.parseUrl('/courses'));
  }

  if (communityStore.currentCohortId() !== cohortId) {
    communityStore.reset();
  }

  const requestedForumId = route.queryParamMap.get('foro');

  communityStore.setCohortId(cohortId);
  communityStore.setLoading(true);
  communityStore.setError(null);

  return communityService.loadCohortData(cohortId).pipe(
    map(({ me, community, forums }) => {
      communityStore.setMe(me);
      communityStore.setCommunity(community);
      communityStore.setForums(forums);

      const activeForums = forums
        .filter(f => !f.isArchived)
        .sort((a, b) => a.displayOrder - b.displayOrder);

      const matched = requestedForumId ? activeForums.find(f => f.id === requestedForumId) : null;
      const targetForumId = matched ? matched.id : (activeForums[0]?.id ?? null);
      communityStore.setSelectedForumId(targetForumId);

      communityStore.setLoading(false);
      return true;
    }),
    catchError((error: unknown): Observable<boolean | UrlTree> => {
      communityStore.setLoading(false);
      if (error instanceof HttpErrorResponse && error.status === 403) {
        logger.info('Access denied to community for cohort', cohortId);
        return of(router.parseUrl(`/courses/${cohortId}/community/access-denied`));
      }
      logger.error('Failed to resolve community access', error);
      communityStore.setError('community.errorState');
      return of(true);
    }),
  );
};
