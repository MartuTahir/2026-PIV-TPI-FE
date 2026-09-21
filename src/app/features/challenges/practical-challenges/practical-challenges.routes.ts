import { Routes } from '@angular/router';

import { AttemptWorkspacePageComponent } from './pages/attempt-workspace-page/attempt-workspace-page.component';

/**
 * Routes for the practical challenges (G05) slice, mounted by the challenges
 * hub under `/challenges/practical`.
 *
 * Opening an attempt carries the notice identifiers: the attempt id is a path
 * parameter, while the challenge and student ids arrive as query parameters.
 */
export const PRACTICAL_CHALLENGES_ROUTES: Routes = [
  { path: '', component: AttemptWorkspacePageComponent },
  { path: 'attempts/:intentoId', component: AttemptWorkspacePageComponent },
];
