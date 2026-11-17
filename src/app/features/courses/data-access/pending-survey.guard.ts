import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { TokenStoreService } from '../../../core/services/token-store.service';
import { firstOverdueSurvey } from './survey-deadline';
import { SurveysService } from './surveys.service';

/**
 * Route guard that stops students who left an academic evaluation survey unanswered past its
 * grace period (see survey-deadline.ts) after the archive of the cohort.
 *
 * Redirects the student to `/courses/:cohortId/survey` of the overdue survey until it is
 * submitted. Within the grace period the survey is only a reminder, and the student navigates
 * freely. Non-student roles bypass this guard.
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

  return surveysService.refreshPendingSurveys(router.currentNavigation()?.id).pipe(
    map(pending => {
      const overdue = firstOverdueSurvey(pending, new Date());
      if (!overdue) {
        return true;
      }
      return router.createUrlTree(['/courses', overdue.cohortId, 'survey']);
    }),
    // Failing to check the pending surveys is not a missing permission: let the student through
    // and check again on the next navigation.
    catchError(() => of(true)),
  );
};
