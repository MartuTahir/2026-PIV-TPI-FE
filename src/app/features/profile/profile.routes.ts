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
];
