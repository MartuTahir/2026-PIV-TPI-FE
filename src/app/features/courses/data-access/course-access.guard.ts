import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { primaryRole } from '../../../core/layout/navigation/navigation';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { CohortMembershipService } from './cohort-membership.service';
import { lastAccessedCourseId } from './course-access.util';

/**
 * NAV-15: a student has no global ranking, market or inventory, only the ones of each course. A
 * global page sends them to that section of the course they opened last, or to their courses when
 * they opened none. The last course is checked first: the record is per browser, not per account,
 * so it can name a course this student is not in. Other roles keep the global page.
 * @param section path of the section inside `/courses/:cohortId`
 */
export function toLastCourse(...section: string[]): CanActivateFn {
  return route => {
    if (primaryRole(inject(TokenStoreService).roles()) !== 'STUDENT') return true;
    const course = lastAccessedCourseId();
    const router = inject(Router);
    const courses = router.createUrlTree(['/courses']);
    if (!course) return courses;
    return inject(CohortMembershipService)
      .getMembership(course)
      .pipe(
        map(() =>
          router.createUrlTree(['/courses', course, ...section], {
            queryParams: route.queryParams,
            fragment: route.fragment ?? undefined,
          }),
        ),
        catchError(() => of(courses)),
      );
  };
}
