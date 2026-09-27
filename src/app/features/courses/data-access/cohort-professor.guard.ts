import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';

import { CohortContextFacade } from './cohort-context.facade';
import { MembershipRole } from './course-cohort.models';
import { CoursesService } from './courses.service';

const ALLOWED_PROFESSOR_ROLES: ReadonlySet<string> = new Set<string>([
  MembershipRole.Manager,
  MembershipRole.Professor,
  MembershipRole.ReadOnlyProfessor,
]);

/**
 * Route guard that ensures only authenticated users with professor/gestor permissions
 * for the requested cohort can access the cohort layout and its subroutes.
 */
export const cohortProfessorGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
): Observable<boolean | UrlTree> | boolean | UrlTree => {
  const router = inject(Router);
  const coursesService = inject(CoursesService);
  const cohortFacade = inject(CohortContextFacade);

  const cohortId = route.paramMap.get('cohortId') ?? route.paramMap.get('courseId');

  if (!cohortId) {
    return router.parseUrl('/courses');
  }

  // If already loaded and matching in facade
  const currentCohort = cohortFacade.cohort();
  const currentMembership = cohortFacade.membership();
  if (
    currentCohort?.id === cohortId &&
    currentMembership &&
    ALLOWED_PROFESSOR_ROLES.has(currentMembership.role) &&
    currentMembership.canRead
  ) {
    return true;
  }

  return coursesService.getMembership(cohortId).pipe(
    map(membership => {
      if (ALLOWED_PROFESSOR_ROLES.has(membership.role) && membership.canRead) {
        cohortFacade.setMembership(membership);
        cohortFacade.loadCohort(cohortId);
        return true;
      }
      return router.parseUrl('/courses');
    }),
    catchError(() => {
      return of(router.parseUrl('/courses'));
    }),
  );
};
