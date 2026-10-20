import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';

/**
 * Routes for the Profile feature.
 */
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.account.profile'),
    loadComponent: () =>
      import('./pages/profile-page/profile-page.component').then(m => m.ProfilePageComponent),
  },
  {
    path: 'sessions',
    title: () => inject(I18nPort).t('profile.sessions.title'),
    loadComponent: () =>
      import('./pages/active-sessions-page/active-sessions-page.component').then(
        m => m.ActiveSessionsPageComponent,
      ),
  },
  {
    path: 'public/:id',
    loadComponent: () =>
      import('./pages/public-profile-page/public-profile-page.component').then(
        m => m.PublicProfilePageComponent,
      ),
  },
  {
    path: 'whitelist-request',
    title: () => inject(I18nPort).t('breadcrumb.whitelistRequest'),
    loadComponent: () =>
      import('./pages/whitelist-request-page/whitelist-request-page.component').then(
        m => m.WhitelistRequestPageComponent,
      ),
  },
];
