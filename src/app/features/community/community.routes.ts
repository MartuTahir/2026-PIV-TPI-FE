import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { communityAccessGuard } from './data-access/community-access.guard';
import { CommunityAccessDeniedPageComponent } from './pages/community-access-denied-page/community-access-denied-page.component';
import { CommunityPageComponent } from './pages/community-page/community-page.component';

/**
 * Routes for the cohort community feature.
 */
export const COMMUNITY_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('community.title'),
    canActivate: [communityAccessGuard],
    component: CommunityPageComponent,
  },
  {
    path: 'access-denied',
    title: () => inject(I18nPort).t('courses.accessDenied.title'),
    component: CommunityAccessDeniedPageComponent,
  },
];
