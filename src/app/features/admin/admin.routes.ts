import { Routes } from '@angular/router';

import type { AdminRoutePlaceholderComponent } from './slices/08-resilience-error-api/ui/admin-route-placeholder.component';

const loadPlaceholder = (): Promise<typeof AdminRoutePlaceholderComponent> =>
  import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
    m => m.AdminRoutePlaceholderComponent,
  );

// Final stub list agreed by the team: each owner only swaps the `loadComponent` of their own line.
export const ADMIN_ROUTES: Routes = [
  // Backoffice (Tema 12) screens share this layout, which shows the ErrorApi notifications.
  {
    path: '',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/backoffice-shell.component').then(
        m => m.BackofficeShellComponent,
      ),
    children: [
      // '' -> real shell today; will be replaced by 07-admin-dashboard-shell
      {
        path: '',
        loadComponent: () =>
          import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
            m => m.AdminDashboardPageComponent,
          ),
      },
      // Placeholder; parameter change history will live in 04-parameter-history
      {
        path: 'parameters/:key/history',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Historial del parámetro' },
      },
      // 'parameters' -> real screen today; will be replaced by 01-parameters-catalog
      {
        path: 'parameters',
        loadComponent: () =>
          import('./pages/parameters-page/parameters-page.component').then(
            m => m.ParametersPageComponent,
          ),
      },
      // Placeholder; administrator accounts management will live in 03-admin-accounts
      { path: 'users', loadComponent: loadPlaceholder, data: { sectionTitle: 'Administradores' } },
      // 11-admin-audit
      {
        path: 'audit',
        loadComponent: () =>
          import('./slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component').then(
            m => m.AdminAuditPageComponent,
          ),
      },
      // 09-llm-providers
      {
        path: 'llm/providers',
        loadComponent: () =>
          import('./slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component').then(
            m => m.LlmProvidersPageComponent,
          ),
      },
      // 10-llm-models
      {
        path: 'llm/models',
        loadComponent: () =>
          import('./slices/10-llm-models/pages/llm-models-page/llm-models-page.component').then(
            m => m.LlmModelsPageComponent,
          ),
      },
      // Placeholder; golden set test cases will live in 12-golden-set-cases
      {
        path: 'llm/golden-set/cases',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Casos del golden set' },
      },
      // Placeholder; golden set evaluation runs will live in 13-golden-set-runs
      {
        path: 'llm/golden-set/runs',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Corridas del golden set' },
      },
      // 06-ingestion-monitor
      {
        path: 'ingestion',
        loadComponent: () =>
          import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
            m => m.IngestionMonitorPageComponent,
          ),
      },
      // Placeholder; the read contracts catalog will live in 14-read-contracts
      {
        path: 'contracts',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Contratos de lectura' },
      },
      // Legacy paths kept as redirects to their new locations
      { path: 'llm-providers', redirectTo: 'llm/providers', pathMatch: 'full' },
      { path: 'calibration', redirectTo: 'llm/golden-set/runs', pathMatch: 'full' },
      // Wildcard catch-all for unknown backoffice sub-routes
      { path: '**', redirectTo: '', pathMatch: 'full' },
    ],
  },
];
