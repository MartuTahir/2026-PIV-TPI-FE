import { Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./slices/07-admin-dashboard-shell/admin-dashboard-home.component').then(
        m => m.AdminDashboardHomeComponent,
      ),
  },
  {
    path: 'parameters',
    loadComponent: () =>
      import('./pages/parameters-page/parameters-page.component').then(
        m => m.ParametersPageComponent,
      ),
  },
  {
    path: 'llm-providers',
    loadComponent: () =>
      import('./pages/llm-providers-page/llm-providers-page.component').then(
        m => m.LlmProvidersPageComponent,
      ),
  },
  {
    path: 'calibration',
    loadComponent: () =>
      import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
        m => m.AdminDashboardPageComponent,
      ),
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
        m => m.AdminDashboardPageComponent,
      ),
  },
  {
    path: 'audit',
    loadComponent: () =>
      import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
        m => m.AdminDashboardPageComponent,
      ),
  },
];
