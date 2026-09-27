import { Routes } from '@angular/router';

// All admin routes are lazy-loaded so each teammate's slice is only fetched on demand.
// This is the final stub list agreed by the team: everyone only swaps the
// `loadComponent` of their own line from now on, avoiding further edits colliding here.
export const ADMIN_ROUTES: Routes = [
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
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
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
  {
    path: 'users',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Administradores' },
  },
  // Placeholder; the audit trail view will live in 11-admin-audit
  {
    path: 'audit',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Auditoría' },
  },
  // 'llm/providers' -> real screen today; will be replaced by 09-llm-providers
  {
    path: 'llm/providers',
    loadComponent: () =>
      import('./pages/llm-providers-page/llm-providers-page.component').then(
        m => m.LlmProvidersPageComponent,
      ),
  },
  // Placeholder; the LLM models catalog will live in 10-llm-models
  {
    path: 'llm/models',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Modelos LLM' },
  },
  // Placeholder; golden set test cases will live in 12-golden-set-cases
  {
    path: 'llm/golden-set/cases',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Casos del golden set' },
  },
  // Placeholder; golden set evaluation runs will live in 13-golden-set-runs
  {
    path: 'llm/golden-set/runs',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Corridas del golden set' },
  },
  // Placeholder; the ingestion monitor will live in 06-ingestion-monitor
  {
    path: 'ingestion',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Monitor de ingesta' },
  },
  // Placeholder; the read contracts catalog will live in 14-read-contracts
  {
    path: 'contracts',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
        m => m.AdminRoutePlaceholderComponent,
      ),
    data: { sectionTitle: 'Contratos de lectura' },
  },
  // Legacy path kept as a redirect; the real route now lives under 'llm/providers'
  { path: 'llm-providers', redirectTo: 'llm/providers', pathMatch: 'full' },
  // Legacy path kept as a redirect; the real route now lives under 'llm/golden-set/runs'
  { path: 'calibration', redirectTo: 'llm/golden-set/runs', pathMatch: 'full' },
];
