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
      import('./slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component').then(
        m => m.ParameterCatalogPageComponent,
      ),
  },
  {
    path: 'parameters/:key/history',
    loadComponent: () =>
      import('./slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component').then(
        m => m.ParameterHistoryPageComponent,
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
