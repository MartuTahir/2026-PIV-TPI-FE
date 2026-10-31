import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { theoreticalTrackingGuard } from './theoretical-challenges/data-access/theoretical-tracking.guard';
import { unsavedChangesGuard } from './data-access/unsaved-changes.guard';
import { readChallengeAuthoringContext } from './utils/challenge-authoring-context.util';

/** Use the course that supplied the authoring link, retaining its organization scope. */
function challengeBreadcrumbPath(route: ActivatedRouteSnapshot): string {
  const context = readChallengeAuthoringContext(route.queryParamMap);
  if (context.origin !== 'course' || !context.courseCohortId || !context.returnUrl) {
    return '/challenges';
  }

  const coursePath = /^((?:\/o\/[a-z0-9-]+)?)\/courses\/([0-9a-f-]+)(?:\/|[?#]|$)/i.exec(
    context.returnUrl,
  );
  if (coursePath?.[2].toLowerCase() !== context.courseCohortId.toLowerCase()) {
    return '/challenges';
  }

  return `${coursePath[1]}/courses/${context.courseCohortId}/general`;
}

/**
 * Routes for the challenges feature.
 */
export const CHALLENGES_ROUTES: Routes = [
  // The student attempt history moved to `/attempts` (see attempts.routes.ts).
  // Kept so links opened before the move do not fall into `:challengeId`.
  { path: 'attempts', pathMatch: 'full', redirectTo: '/attempts' },
  {
    path: '',
    pathMatch: 'full',
    canMatch: [permissionGuard('authorChallenges')],
    title: () => inject(I18nPort).t('teacherCatalog.title'),
    component: ChallengeListPageComponent,
  },
  // Course-launched challenges return to their course; catalog-launched screens keep the catalog.
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.items.challenges'),
    data: { breadcrumbPath: challengeBreadcrumbPath },
    children: [
      {
        path: 'new',
        canMatch: [permissionGuard('authorChallenges')],
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('challengeForm.createTitle'),
        loadComponent: () =>
          import('./pages/challenge-create-page/challenge-create-page.component').then(
            m => m.ChallengeCreatePageComponent,
          ),
      },
      {
        path: 'library',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('challengeLibrary.title'),
        loadComponent: () =>
          import('./pages/challenge-library-page/challenge-library-page.component').then(
            m => m.ChallengeLibraryPageComponent,
          ),
      },
      {
        path: 'marketplace',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('challengeMarketplace.title'),
        loadComponent: () =>
          import('./pages/challenge-marketplace-page/challenge-marketplace-page.component').then(
            m => m.ChallengeMarketplacePageComponent,
          ),
      },
      {
        // Read-only staff preview (#302): no attempt, no lives, no items.
        path: ':challengeId/preview',
        canMatch: [permissionGuard('previewChallenges')],
        title: () => inject(I18nPort).t('challengePreview.title'),
        loadComponent: () =>
          import('./pages/challenge-preview-page/challenge-preview-page.component').then(
            m => m.ChallengePreviewPageComponent,
          ),
      },
      {
        path: ':challengeId/edit',
        canMatch: [permissionGuard('authorChallenges')],
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('challengeForm.editTitle'),
        data: { readOnly: false },
        loadComponent: () =>
          import('./pages/challenge-create-page/challenge-create-page.component').then(
            m => m.ChallengeCreatePageComponent,
          ),
      },
      {
        path: ':challengeId/view',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('challengeForm.viewTitle'),
        data: { readOnly: true },
        loadComponent: () =>
          import('./pages/challenge-create-page/challenge-create-page.component').then(
            m => m.ChallengeCreatePageComponent,
          ),
      },
      {
        path: 'practical',
        loadChildren: () =>
          import('./practical-challenges/practical-challenges.routes').then(
            m => m.PRACTICAL_CHALLENGES_ROUTES,
          ),
      },
      {
        path: 'theoretical',
        title: () => inject(I18nPort).t('teacherCatalog.theoreticalBank'),
        loadChildren: () =>
          import('./theoretical-challenges/theoretical-challenges.routes').then(
            m => m.THEORETICAL_CHALLENGES_ROUTES,
          ),
      },
      {
        path: ':challengeId/tracking',
        canMatch: [permissionGuard('authorChallenges'), theoreticalTrackingGuard],
        title: () => inject(I18nPort).t('submissionTracking.title'),
        loadComponent: () =>
          import('./theoretical-challenges/pages/submission-tracking-page/submission-tracking-page.component').then(
            m => m.TheoreticalSubmissionTrackingPageComponent,
          ),
      },
      {
        path: ':challengeId/tracking',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('submissionTracking.title'),
        loadComponent: () =>
          import('./pages/submission-tracking-page/submission-tracking-page.component').then(
            m => m.SubmissionTrackingPageComponent,
          ),
      },
      {
        path: ':challengeId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
      },
      {
        path: ':challengeId/courses/:courseId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
      },
      {
        path: 'courses/:courseId/challenges/:challengeId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
      },
      {
        path: ':challengeId',
        canMatch: [permissionGuard('authorChallenges')],
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('challengeForm.editTitle'),
        component: ChallengeDetailPageComponent,
      },
    ],
  },
];
