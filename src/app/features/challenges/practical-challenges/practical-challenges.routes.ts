import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';

import { AttemptWorkspacePageComponent } from './pages/attempt-workspace-page/attempt-workspace-page.component';

/**
 * Routes for the practical challenges (G05) slice, mounted by the challenges
 * hub under `/challenges/practical`.
 *
 * The attempt workspace carries the opening notice identifiers: the attempt id
 * is a path parameter, while the challenge and student ids arrive as query
 * parameters. The professor authoring routes are lazy loaded, so the authoring
 * pages never add weight to opening an attempt.
 */
export const PRACTICAL_CHALLENGES_ROUTES: Routes = [
  { path: '', component: AttemptWorkspacePageComponent },
  { path: 'attempts/:intentoId', component: AttemptWorkspacePageComponent },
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
    canMatch: [permissionGuard('authorChallenges')],
    loadComponent: () =>
      import('./pages/challenge-content-page/challenge-content-page.component').then(
        m => m.ChallengeContentPageComponent,
      ),
  },
];
