import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';

/**
 * Student attempt history, mounted by the root router at `/attempts`.
 *
 * Deliberately outside `CHALLENGES_ROUTES`: that hub is the authoring catalog
 * and only PROFESSOR opens it, so keeping the student screen under
 * `/challenges/attempts` would break it the day a guard lands on the hub.
 * The old path stays as a redirect in `challenges.routes.ts`.
 */
export const ATTEMPTS_ROUTES: Routes = [
  {
    path: '',
    canMatch: [permissionGuard('viewOwnAttempts')],
    title: () => inject(I18nPort).t('myAttempts.title'),
    loadComponent: () =>
      import('./pages/my-attempts-page/my-attempts-page.component').then(
        m => m.MyAttemptsPageComponent,
      ),
  },
  {
    // Review of a corrected practical attempt. The challenge id travels as a query param
    // because Motor reads an attempt through its challenge and the route only has the attempt.
    path: ':attemptId/review',
    canMatch: [permissionGuard('viewOwnAttempts')],
    title: () => inject(I18nPort).t('practicalReview.title'),
    loadComponent: () =>
      import('./practical-review/pages/practical-review-page/practical-review-page.component').then(
        m => m.PracticalReviewPageComponent,
      ),
  },
];
