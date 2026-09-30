import { Routes } from '@angular/router';
import { ChallengeListPageComponent } from './pages/challenge-list-page/challenge-list-page.component';
import { ChallengeDetailPageComponent } from './pages/challenge-detail-page/challenge-detail-page.component';
import { ChallengeSolvePageComponent } from './pages/challenge-solve-page/challenge-solve-page.component';

/**
 * Routes for the challenges feature.
 */
export const CHALLENGES_ROUTES: Routes = [
  { path: '', component: ChallengeListPageComponent },
  {
    path: 'practical',
    loadChildren: () =>
      import('./practical-challenges/practical-challenges.routes').then(
        m => m.PRACTICAL_CHALLENGES_ROUTES,
      ),
  },
  {
    path: 'theoretical',
    loadChildren: () =>
      import('./theoretical-challenges/theoretical-challenges.routes').then(
        m => m.THEORETICAL_CHALLENGES_ROUTES,
      ),
  },
  {
    // Dev/demo-only vista simulada for HU2/5 #1129-#1131 — not a production
    // docente-facing route; the real "Publicar" trigger doesn't exist yet.
    path: 'demo/publish-message',
    loadComponent: () =>
      import('./pages/challenge-publish-preview-page/challenge-publish-preview-page.component').then(
        m => m.ChallengePublishPreviewPageComponent,
      ),
  },
  { path: ':challengeId', component: ChallengeDetailPageComponent },
  { path: ':challengeId/submit', component: ChallengeSolvePageComponent },
];
