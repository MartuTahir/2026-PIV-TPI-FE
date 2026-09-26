import { Routes } from '@angular/router';
import { AdminDashboardPageComponent } from './pages/admin-dashboard-page/admin-dashboard-page.component';
import { ParametersPageComponent } from './pages/parameters-page/parameters-page.component';
import { LlmProvidersPageComponent } from './pages/llm-providers-page/llm-providers-page.component';

export const ADMIN_ROUTES: Routes = [
  { path: '', component: AdminDashboardPageComponent },
  { path: 'parameters', component: ParametersPageComponent },
  { path: 'llm-providers', component: LlmProvidersPageComponent },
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
    path: 'whitelist',
    loadComponent: () =>
      import('./pages/whitelist-admin-page/whitelist-admin-page.component').then(
        m => m.WhitelistAdminPageComponent,
      ),
  },
  {
    path: 'configuracion',
    loadComponent: () =>
      import('./pages/global-config-page/global-config-page.component').then(
        m => m.GlobalConfigPageComponent,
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
