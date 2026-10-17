import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import { I18nPort } from '../../../core/i18n';
import { unsavedChangesGuard } from '../data-access/unsaved-changes.guard';

import { AttemptLaunchPageComponent } from './pages/attempt-launch-page/attempt-launch-page.component';

/**
 * Routes for the practical challenges (G05) slice, mounted by the challenges
 * hub under `/challenges/practical`.
 *
 * An attempt opens the launch page: coding happens in the desktop assessment
 * app, and the page pairs it with the attempt (G05-HU-57). The attempt id is a
 * path parameter; the challenge and student ids that the roadmap still sends
 * as query parameters are not needed and are ignored. The Monaco web workspace
 * (`AttemptWorkspacePageComponent`) is deprecated and no longer routed. The
 * Sokoban "code gates" minigame (`sokoban/:challengeId`) is played by the student
 * on its own lazy loaded screen. The professor authoring routes are lazy loaded,
 * so the authoring pages never add weight to opening an attempt.
 */
export const PRACTICAL_CHALLENGES_ROUTES: Routes = [
  { path: 'attempts/:attemptId', component: AttemptLaunchPageComponent },
  {
    path: 'attempts/:intentoId/evidence',
    canMatch: [permissionGuard('viewAttemptEvidence')],
    loadComponent: () =>
      import('./evidence/pages/evidence-panel-page/evidence-panel-page.component').then(
        m => m.EvidencePanelPageComponent,
      ),
  },
  {
    path: 'sokoban/:challengeId',
    title: () => inject(I18nPort).t('sokoban.routeTitle'),
    loadComponent: () =>
      import('./pages/sokoban-play-page/sokoban-play-page.component').then(
        m => m.SokobanPlayPageComponent,
      ),
  },
  {
    path: 'authoring/:challengeId',
    pathMatch: 'full',
    redirectTo: 'edit/:challengeId',
  },
  {
    path: 'edit/:challengeId',
    canMatch: [permissionGuard('authorChallenges')],
    loadComponent: () =>
      import('./pages/template-authoring-v2-page/template-authoring-v2-page.component').then(
        m => m.TemplateAuthoringV2PageComponent,
      ),
  },
  {
    path: 'setup/:challengeId',
    canMatch: [permissionGuard('authorChallenges')],
    loadComponent: () =>
      import('./pages/challenge-content-page/challenge-content-page.component').then(
        m => m.ChallengeContentPageComponent,
      ),
  },
  {
    path: 'auto-grading/:challengeId',
    canMatch: [permissionGuard('authorChallenges'), permissionGuard('configureAutoGrading')],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./auto-grading/pages/auto-grading-page/auto-grading-page.component').then(
        m => m.AutoGradingPageComponent,
      ),
  },
];
