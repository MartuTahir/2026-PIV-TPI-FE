import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { primaryRole } from '../../../core/layout/navigation/navigation';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { lastAccessedCourseId } from './course-access.util';

/**
 * NAV-15: a student has no global ranking, market or inventory, only the ones of each course. A
 * global page sends them to that section of the course they opened last, or to their courses when
 * they opened none. Other roles keep the global page.
 * @param section path of the section inside `/courses/:cohortId`
 */
export function toLastCourse(...section: string[]): CanActivateFn {
  return route => {
    if (primaryRole(inject(TokenStoreService).roles()) !== 'STUDENT') return true;
    const course = lastAccessedCourseId();
    const router = inject(Router);
    if (!course) return router.createUrlTree(['/courses']);
    return router.createUrlTree(['/courses', course, ...section], {
      queryParams: route.queryParams,
      fragment: route.fragment ?? undefined,
    });
  };
}
