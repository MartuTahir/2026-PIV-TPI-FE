import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { theoreticalTrackingGuard } from './theoretical-challenges/data-access/theoretical-tracking.guard';
import { unsavedChangesGuard } from './data-access/unsaved-changes.guard';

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
  // Everything else hangs from the catalog: the group names "Desafíos" in the top bar and sends its crumb
  // to the catalog, so these screens need no back link of their own.
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.items.challenges'),
    data: { breadcrumbPath: '/challenges' },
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
