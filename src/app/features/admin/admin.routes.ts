import { Routes } from '@angular/router';
import { AdminDashboardPageComponent } from './pages/admin-dashboard-page/admin-dashboard-page.component';
import { ParametersPageComponent } from './pages/parameters-page/parameters-page.component';
import { LlmProvidersPageComponent } from './slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component';

export const ADMIN_ROUTES: Routes = [
  { path: '', component: AdminDashboardPageComponent },
  { path: 'parameters', component: ParametersPageComponent },
  { path: 'llm-providers', component: LlmProvidersPageComponent },
  {
    path: 'llm/models',
    loadComponent: () =>
      import('./slices/10-llm-models/pages/llm-models-page/llm-models-page.component').then(
        m => m.LlmModelsPageComponent,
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
    path: 'ingestion',
    loadComponent: () =>
      import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
        m => m.IngestionMonitorPageComponent,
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
