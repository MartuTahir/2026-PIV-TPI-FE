import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { theoreticalTrackingGuard } from './theoretical-challenges/data-access/theoretical-tracking.guard';
import { withI18n } from '../../core/i18n/with-i18n';

/**
 * Routes for the challenges feature.
 */
export const CHALLENGES_ROUTES: Routes = [
  // The student attempt history moved to `/attempts` (see attempts.routes.ts).
  // Kept so links opened before the move do not fall into `:challengeId`.
  { path: 'attempts', pathMatch: 'full', redirectTo: '/attempts' },
  // Challenges live inside their course: the bare catalog address sends to the courses.
  { path: '', pathMatch: 'full', redirectTo: '/courses' },
  // Everything else hangs from the catalog: the group names "Desafíos" in the top bar and sends its crumb
  // to the catalog, so these screens need no back link of their own.
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.items.challenges'),
    // Challenges are reached from their course, not from a catalog: "Desafíos" is not a crumb.
    data: { breadcrumbHidden: true },
    children: [
      {
        path: 'new',
        canMatch: [permissionGuard('authorChallenges')],
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('challengeForm.createTitle'),
        loadComponent: withI18n(
          [
            'challenge-create',
            'challenge-form',
            'challenges-misc',
            'practical-authoring-v2',
            'rubric-authoring',
          ],
          () =>
            import('./pages/challenge-create-page/challenge-create-page.component').then(
              m => m.ChallengeCreatePageComponent,
            ),
        ),
      },
      // No longer reachable: the library and the marketplace send to the courses.
      { path: 'library', pathMatch: 'full', redirectTo: '/courses' },
      { path: 'marketplace', pathMatch: 'full', redirectTo: '/courses' },
      {
        // Read-only staff preview (#302): no attempt, no lives, no items.
        path: ':challengeId/preview',
        canMatch: [permissionGuard('previewChallenges')],
        title: () => inject(I18nPort).t('challengePreview.title'),
        loadComponent: withI18n(
          ['challenges-misc', 'roadmap-misc', 'theory-bank', 'theory-bank-ui'],
          () =>
            import('./pages/challenge-preview-page/challenge-preview-page.component').then(
              m => m.ChallengePreviewPageComponent,
            ),
        ),
      },
      {
        path: ':challengeId/edit',
        canMatch: [permissionGuard('authorChallenges')],
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('challengeForm.editTitle'),
        data: { readOnly: false },
        loadComponent: withI18n(
          [
            'challenge-create',
            'challenge-form',
            'challenges-misc',
            'practical-authoring-v2',
            'rubric-authoring',
          ],
          () =>
            import('./pages/challenge-create-page/challenge-create-page.component').then(
              m => m.ChallengeCreatePageComponent,
            ),
        ),
      },
      {
        path: ':challengeId/view',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('challengeForm.viewTitle'),
        data: { readOnly: true },
        loadComponent: withI18n(
          [
            'challenge-create',
            'challenge-form',
            'challenges-misc',
            'practical-authoring-v2',
            'rubric-authoring',
          ],
          () =>
            import('./pages/challenge-create-page/challenge-create-page.component').then(
              m => m.ChallengeCreatePageComponent,
            ),
        ),
      },
      {
        path: 'practical',
        loadChildren: withI18n(
          [
            'accounting',
            'attempt-launch',
            'challenge-form',
            'challenges-misc',
            'courses',
            'evidence-panel',
            'practical-review',
            'roadmap-misc',
            'sql-attempt',
          ],
          () =>
            import('./practical-challenges/practical-challenges.routes').then(
              m => m.PRACTICAL_CHALLENGES_ROUTES,
            ),
        ),
      },
      {
        path: 'theoretical',
        title: () => inject(I18nPort).t('teacherCatalog.theoreticalBank'),
        loadChildren: withI18n(
          ['challenges-misc', 'my-quiz', 'theoretical', 'theory-bank', 'theory-bank-ui'],
          () =>
            import('./theoretical-challenges/theoretical-challenges.routes').then(
              m => m.THEORETICAL_CHALLENGES_ROUTES,
            ),
        ),
      },
      {
        path: ':challengeId/tracking',
        canMatch: [permissionGuard('authorChallenges'), theoreticalTrackingGuard],
        title: () => inject(I18nPort).t('submissionTracking.title'),
        loadComponent: withI18n(
          ['challenges-misc', 'courses', 'theory-bank', 'theory-bank-ui'],
          () =>
            import('./theoretical-challenges/pages/submission-tracking-page/submission-tracking-page.component').then(
              m => m.TheoreticalSubmissionTrackingPageComponent,
            ),
        ),
      },
      {
        path: ':challengeId/tracking',
        canMatch: [permissionGuard('authorChallenges')],
        title: () => inject(I18nPort).t('submissionTracking.title'),
        loadComponent: withI18n(['challenges-misc', 'courses'], () =>
          import('./pages/submission-tracking-page/submission-tracking-page.component').then(
            m => m.SubmissionTrackingPageComponent,
          ),
        ),
      },
      {
        path: ':challengeId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: withI18n(['challenges-misc', 'profile'], () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
        ),
      },
      {
        path: ':challengeId/courses/:courseId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: withI18n(['challenges-misc', 'profile'], () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
        ),
      },
      {
        path: 'courses/:courseId/challenges/:challengeId/attempts',
        canMatch: [permissionGuard('viewCourseAttempts')],
        title: () => inject(I18nPort).t('studentAttempts.title'),
        loadComponent: withI18n(['challenges-misc', 'profile'], () =>
          import('./pages/challenge-student-attempts-page/challenge-student-attempts-page.component').then(
            m => m.ChallengeStudentAttemptsPageComponent,
          ),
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
