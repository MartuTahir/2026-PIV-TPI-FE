import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, PRIMARY_OUTLET, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { SurveysService } from './surveys.service';

/**
 * Route guard that prevents students from advancing in the platform if they have
 * pending academic evaluation surveys for archived cohorts.
 *
 * Redirects the student directly to `/courses/:cohortId/survey` until all mandatory
 * questions are submitted. Non-student roles bypass this guard.
 */
export const pendingSurveyGuard: CanActivateFn & CanActivateChildFn = (_route, state) => {
  const tokenStore = inject(TokenStoreService);
  const surveysService = inject(SurveysService);
  const router = inject(Router);

  // Only student accounts are subject to mandatory cohort evaluations
  const isStudent = tokenStore.roles().includes('STUDENT');
  if (!isStudent) {
    return true;
  }

  // Allow navigation to the survey response pages themselves
  const [feature, resource, page] =
    router
      .parseUrl(state.url)
      .root.children[PRIMARY_OUTLET]?.segments.map(segment => segment.path) ?? [];
  if (feature === 'courses' && (resource === 'surveys' || page === 'survey')) {
    return true;
  }

  return surveysService.refreshPendingSurveys().pipe(
    map(pending => {
      if (!pending || pending.length === 0) {
        return true;
      }
      // Proactively route student to the first pending survey
      return router.createUrlTree(['/courses', pending[0].cohortId, 'survey']);
    }),
    // Failing to check the pending surveys is not a missing permission: let the student through
    // and check again on the next navigation.
    catchError(() => of(true)),
  );
};
