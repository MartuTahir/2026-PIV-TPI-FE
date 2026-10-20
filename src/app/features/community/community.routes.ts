import { Routes } from '@angular/router';

import { communityAccessGuard } from './data-access/community-access.guard';
import { CommunityAccessDeniedPageComponent } from './pages/community-access-denied-page/community-access-denied-page.component';
import { CommunityPageComponent } from './pages/community-page/community-page.component';

/**
 * Routes for the cohort community feature.
 */
export const COMMUNITY_ROUTES: Routes = [
  {
    path: '',
    canActivate: [communityAccessGuard],
    component: CommunityPageComponent,
  },
  {
    path: 'posts/:postId',
    canActivate: [communityAccessGuard],
    loadComponent: () =>
      import('./pages/thread-page/thread-page.component').then(m => m.ThreadPageComponent),
  },
  {
    path: 'access-denied',
    component: CommunityAccessDeniedPageComponent,
  },
];
