import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { PendingSurvey } from './survey.models';
import { SurveysService } from './surveys.service';

/**
 * Route guard that prevents students from advancing in the platform if they have
 * pending academic evaluation surveys for archived cohorts.
 *
 * Redirects the student directly to `/courses/:cohortId/survey` until all mandatory
 * questions are submitted. Non-student roles bypass this guard.
 *
 * Only the first check of a session holds the navigation back. Once the student is known to have
 * no pending survey, later navigations go through at once and the check runs in the background:
 * if it finds a survey, the student is redirected then. A student whose cohort is archived while
 * they browse may therefore see a course screen for a moment before the redirect.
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
  if (state.url.includes('/survey')) {
    return true;
  }

  const navigationId = router.currentNavigation()?.id;
  const surveyOf = (pending: readonly PendingSurvey[]): UrlTree =>
    router.createUrlTree(['/courses', pending[0].cohortId, 'survey']);

  if (surveysService.pendingSurveysKnown() && !surveysService.hasPendingSurveys()) {
    surveysService.watchForNewPendingSurveys(navigationId).subscribe(pending => {
      // Only a student still inside a course is sent to the survey; elsewhere it can wait.
      if (router.url.startsWith('/courses/') && !router.url.includes('/survey')) {
        void router.navigateByUrl(surveyOf(pending));
      }
    });
    return true;
  }

  return surveysService.refreshPendingSurveys(navigationId).pipe(
    // Proactively route student to the first pending survey
    map(pending => (!pending || pending.length === 0 ? true : surveyOf(pending))),
    // Failing to check the pending surveys is not a missing permission: let the student through
    // and check again on the next navigation.
    catchError(() => of(true)),
  );
};
