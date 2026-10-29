import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { defaultIfEmpty, map } from 'rxjs';

import { Capability, PermissionsService } from '../../../core/services/permissions.service';
import { UserCapabilitiesService } from '../../../core/services/user-capabilities.service';
import { ACCESS_DENIED_PATH, COHORT_ID_PARAM } from './cohort-membership.guard';

/**
 * Keeps a cohort tab out of reach of a member whose pack lacks the permission its endpoints
 * require. Courses answers the cohort membership of an ADMIN as a read-only professor, so the
 * membership guards let it in, but its pack has no `course.content.read`,
 * `course.attendances.read` nor `course.cohort.configure` and every request of those tabs is a 403.
 * The redirect stays inside the cohort, on a tab the member can open.
 */
export function cohortCapabilityGuard(capability: Capability, fallbackTab: string): CanActivateFn {
  return route => {
    const permissions = inject(PermissionsService);
    const capabilities = inject(UserCapabilitiesService);
    const router = inject(Router);
    const id = route.pathFromRoot
      .map(snapshot => snapshot.paramMap.get(COHORT_ID_PARAM))
      .find(value => value !== null);
    if (!id) return router.parseUrl(ACCESS_DENIED_PATH);
    const decide = (): true | ReturnType<Router['createUrlTree']> =>
      permissions.can(capability) ? true : router.createUrlTree(['/courses', id, fallbackTab]);
    if (capabilities.state() !== 'loading') return decide();
    // Same as permissionGuard: an empty load answers with the denial instead of an EmptyError.
    return capabilities.ensureLoaded().pipe(defaultIfEmpty('error' as const), map(decide));
  };
}
