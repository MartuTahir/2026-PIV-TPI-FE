import { inject } from '@angular/core';
import { Router, Routes, UrlTree } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';
import { lastAccessedCourseId } from '../courses/data-access/course-access.util';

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
        // NAV-14: a student's attempts live in each course ("Mi progreso" > Intentos). The global
        // list sends them to the course they opened last, or to their courses when there is none.
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard('viewOwnAttempts')],
        redirectTo: (): UrlTree => {
          const router = inject(Router);
          const course = lastAccessedCourseId();
          return course
            ? router.createUrlTree(['/courses', course, 'progress', 'attempts'])
            : router.createUrlTree(['/courses']);
        },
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
    ],
  },
];
