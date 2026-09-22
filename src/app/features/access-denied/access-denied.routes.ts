import { Routes } from '@angular/router';

/**
 * Routes for the access-denied feature.
 */
export const ACCESS_DENIED_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/access-denied-page/access-denied-page.component').then(
        m => m.AccessDeniedPageComponent,
      ),
  },
];
