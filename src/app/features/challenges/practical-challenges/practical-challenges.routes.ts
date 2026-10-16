import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';

import { PracticalAttemptPageComponent } from './pages/practical-attempt-page/practical-attempt-page.component';

/**
 * Routes for the practical challenges (G05) slice, mounted by the challenges
 * hub under `/challenges/practical`.
 *
 * An attempt opens the practical attempt page. An inline attempt (bug hunting
 * or code completion) is solved there, in the browser; any other attempt is
 * coded in the desktop assessment app, and the launch page the entry renders
 * pairs it with the attempt (G05-HU-57). The attempt id is a
 * path parameter; the challenge and student ids that the roadmap still sends
 * as query parameters are not needed and are ignored. The Monaco web workspace
 * (`AttemptWorkspacePageComponent`) is deprecated and no longer routed. The
 * professor authoring routes are lazy loaded, so the authoring pages never add
 * weight to opening an attempt.
 */
export const PRACTICAL_CHALLENGES_ROUTES: Routes = [
  { path: 'attempts/:attemptId', component: PracticalAttemptPageComponent },
  {
    path: 'attempts/:intentoId/evidence',
    canMatch: [permissionGuard('viewAttemptEvidence')],
    loadComponent: () =>
      import('./evidence/pages/evidence-panel-page/evidence-panel-page.component').then(
        m => m.EvidencePanelPageComponent,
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
];
