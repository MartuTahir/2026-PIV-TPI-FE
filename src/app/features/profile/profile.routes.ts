import { Routes } from '@angular/router';

/**
 * Routes for the Profile feature.
 */
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/profile-page/profile-page.component').then(m => m.ProfilePageComponent),
  },
  {
    path: 'sessions',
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
    loadComponent: () =>
      import('./pages/whitelist-request-page/whitelist-request-page.component').then(
        m => m.WhitelistRequestPageComponent,
      ),
  },
];
