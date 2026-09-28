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
  { path: ':challengeId', component: ChallengeDetailPageComponent },
  { path: ':challengeId/submit', component: ChallengeSolvePageComponent },
];
