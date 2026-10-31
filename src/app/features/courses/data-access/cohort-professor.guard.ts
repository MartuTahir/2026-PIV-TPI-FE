import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  CanMatchFn,
  Router,
  UrlTree,
} from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';

import { CohortContextFacade } from './cohort-context.facade';
import {
  ACCESS_DENIED_PATH,
  COHORT_ID_PARAM,
  membershipFailureRedirect,
} from './cohort-membership.guard';
import { CohortMembershipService } from './cohort-membership.service';
import { MembershipRole } from './course-cohort.models';

const ALLOWED_PROFESSOR_ROLES: ReadonlySet<string> = new Set<string>([
  MembershipRole.Manager,
  MembershipRole.Professor,
  MembershipRole.ReadOnlyProfessor,
]);

/**
 * Lets into the professor cohort layout only members whose cohort role is a
 * teaching one, and hydrates the layout context with that membership. Runs
 * after cohortMembershipGuard and reuses its cached membership, so it adds no
 * extra request. Like that guard, it only controls navigation: the backend
 * enforces authorization on every request.
 */
export const cohortProfessorGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
): Observable<boolean | UrlTree> | UrlTree | boolean => {
  const router = inject(Router);
  const membershipService = inject(CohortMembershipService);
  const cohortFacade = inject(CohortContextFacade);

  const cohortId =
    route.paramMap.get(COHORT_ID_PARAM) ?? route.parent?.paramMap.get(COHORT_ID_PARAM);
  if (!cohortId) {
    return router.parseUrl(ACCESS_DENIED_PATH);
  }

  const cachedMembership = cohortFacade.membership();
  if (cachedMembership?.courseCohortId === cohortId) {
    if (!ALLOWED_PROFESSOR_ROLES.has(cachedMembership.role) || !cachedMembership.canRead) {
      return router.parseUrl(`/courses/${cohortId}/general`);
    }
    cohortFacade.loadCohort(cohortId);
    return true;
  }

  return membershipService.getMembership(cohortId).pipe(
    map(membership => {
      if (!ALLOWED_PROFESSOR_ROLES.has(membership.role) || !membership.canRead) {
        return router.parseUrl(`/courses/${cohortId}/general`);
      }
      cohortFacade.setMembership(membership);
      cohortFacade.loadCohort(cohortId);
      return true;
    }),
    catchError((error: unknown) => of(membershipFailureRedirect(router, cohortId, error))),
  );
};

/**
 * Matches a route only for the cohort's teaching members, so a path shared with the
 * student version (`market`) falls through to the student route for everyone else.
 * `canMatch` runs before route params exist, so the cohort id is read from the URL
 * being navigated to (`/courses/:cohortId/...`). Reuses the cached membership.
 */
export const cohortProfessorMatch: CanMatchFn = () => {
  const membershipService = inject(CohortMembershipService);
  const segments =
    inject(Router).currentNavigation()?.extractedUrl.root.children['primary']?.segments ?? [];
  const coursesAt = segments.findIndex(s => s.path === 'courses');
  const cohortId = coursesAt < 0 ? undefined : segments[coursesAt + 1]?.path;
  if (!cohortId) return false;
  return membershipService.getMembership(cohortId).pipe(
    map(m => ALLOWED_PROFESSOR_ROLES.has(m.role) && m.canRead),
    catchError(() => of(false)),
  );
};
