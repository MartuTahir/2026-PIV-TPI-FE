import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';
import { toLastCourse } from '../courses/data-access/course-access.guard';
import { withI18n } from '../../core/i18n/with-i18n';

/**
 * Student attempt history, mounted by the root router at `/attempts`.
 *
 * Deliberately outside `CHALLENGES_ROUTES`: that hub is the authoring catalog
 * and only PROFESSOR opens it, so keeping the student screen under
 * `/challenges/attempts` would break it the day a guard lands on the hub.
 * The old path stays as a redirect in `challenges.routes.ts`.
 */
export const ATTEMPTS_ROUTES: Routes = [
  // The review hangs from "Mis intentos": the group names it in the top bar and sends its crumb to the
  // list, which is titled the same, so it is not repeated on the list.
  {
    path: '',
    title: () => inject(I18nPort).t('myAttempts.title'),
    data: { breadcrumbPath: '/attempts' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard('viewOwnAttempts')],
        // A student's attempts live in each course, under Mi progreso.
        canActivate: [toLastCourse('progress', 'attempts')],
        title: () => inject(I18nPort).t('myAttempts.title'),
        loadComponent: withI18n(['challenges-misc', 'practical-review', 'roadmap-misc'], () =>
          import('./pages/my-attempts-page/my-attempts-page.component').then(
            m => m.MyAttemptsPageComponent,
          ),
        ),
      },
      {
        // Review of a corrected practical attempt. The challenge id travels as a query param
        // because Motor reads an attempt through its challenge and the route only has the attempt.
        path: ':attemptId/review',
        canMatch: [permissionGuard('viewOwnAttempts')],
        title: () => inject(I18nPort).t('practicalReview.title'),
        loadComponent: withI18n(
          [
            'accounting',
            'attempt-launch',
            'challenges-misc',
            'community',
            'courses',
            'evidence-panel',
            'practical-authoring-v2',
            'practical-review',
            'rubric-authoring',
            'sql-attempt',
          ],
          () =>
            import('./practical-review/pages/practical-review-page/practical-review-page.component').then(
              m => m.PracticalReviewPageComponent,
            ),
        ),
      },
    ],
  },
];
