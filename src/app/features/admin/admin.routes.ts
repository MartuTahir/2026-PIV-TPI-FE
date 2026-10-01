import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

import type { AdminRoutePlaceholderComponent } from './slices/08-resilience-error-api/ui/admin-route-placeholder.component';

const loadPlaceholder = (): Promise<typeof AdminRoutePlaceholderComponent> =>
  import('./slices/08-resilience-error-api/ui/admin-route-placeholder.component').then(
    m => m.AdminRoutePlaceholderComponent,
  );

// Final stub list agreed by the team: each owner only swaps the `loadComponent` of their own line.
export const ADMIN_ROUTES: Routes = [
  // Screens rendered outside the Backoffice shell. They are listed before it on purpose:
  // the shell's wildcard child would otherwise capture their paths.
  {
    path: 'users',
    loadComponent: () =>
      import('./pages/users-list-page/users-list-page.component').then(
        m => m.UsersListPageComponent,
      ),
  },
  {
    path: 'users/new',
    canMatch: [permissionGuard('createUsers')],
    loadComponent: () =>
      import('./pages/user-create-page/user-create-page.component').then(
        m => m.UserCreatePageComponent,
      ),
  },
  {
    path: 'users/:id/role',
    loadComponent: () =>
      import('./pages/user-role-page/user-role-page.component').then(m => m.UserRolePageComponent),
  },
  {
    path: 'users/:id/delete',
    loadComponent: () =>
      import('./pages/user-delete-page/user-delete-page.component').then(
        m => m.UserDeletePageComponent,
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
    path: 'settings',
    canMatch: [permissionGuard('editGlobalConfig')],
    loadComponent: () =>
      import('./pages/global-config-page/global-config-page.component').then(
        m => m.GlobalConfigPageComponent,
      ),
  },
  {
    path: 'notification-triggers',
    loadComponent: () =>
      import('./pages/trigger-catalog-page/trigger-catalog-page.component').then(
        m => m.TriggerCatalogPageComponent,
      ),
  },
  // Backoffice (Tema 12) screens share this layout, which shows the ErrorApi notifications.
  {
    path: '',
    loadComponent: () =>
      import('./slices/08-resilience-error-api/backoffice-shell.component').then(
        m => m.BackofficeShellComponent,
      ),
    children: [
      // 07-admin-dashboard-shell
      {
        path: '',
        loadComponent: () =>
          import('./slices/07-admin-dashboard-shell/admin-dashboard-home.component').then(
            m => m.AdminDashboardHomeComponent,
          ),
      },
      // 04-parameter-history
      {
        path: 'parameters/:key/history',
        loadComponent: () =>
          import('./slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component').then(
            m => m.ParameterHistoryPageComponent,
          ),
      },
      // 01-parameters-catalog (editing global configuration is ADMIN-only)
      {
        path: 'parameters',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component').then(
            m => m.ParameterCatalogPageComponent,
          ),
      },
      // 03-admin-accounts (/admin/users belongs to the user management screens above)
      {
        path: 'admins',
        loadComponent: () =>
          import('./slices/03-admin-accounts/pages/admin-accounts-page/admin-accounts-page.component').then(
            m => m.AdminAccountsPageComponent,
          ),
      },
      // 11-admin-audit
      {
        path: 'audit',
        loadComponent: () =>
          import('./slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component').then(
            m => m.AdminAuditPageComponent,
          ),
      },
      // 09-llm-providers (editing global configuration is ADMIN-only)
      {
        path: 'llm/providers',
        canMatch: [permissionGuard('editGlobalConfig')],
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
      // 14-read-contracts
      {
        path: 'contracts',
        loadComponent: () =>
          import('./slices/14-read-contracts/pages/read-contracts-page/read-contracts-page.component').then(
            m => m.ReadContractsPageComponent,
          ),
      },
      // Placeholder; the teacher panel (HU12) will replace this line
      {
        path: 'reports/teacher/:courseId',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Panel docente' },
      },
      // Placeholder; the CSAT KPIs dashboard (HU13) will replace this line
      {
        path: 'reports/kpis',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'KPIs de satisfacción' },
      },
      // Placeholder; the dynamic report builder (US-15) will replace this line
      {
        path: 'reports/builder',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Reportes dinámicos' },
      },
      // Placeholder; the alert thresholds and active alerts (HU14) will replace this line
      {
        path: 'alerts',
        loadComponent: loadPlaceholder,
        data: { sectionTitle: 'Alertas' },
      },
      // Legacy paths kept as redirects to their new locations
      { path: 'llm-providers', redirectTo: 'llm/providers', pathMatch: 'full' },
      { path: 'calibration', redirectTo: 'llm/golden-set/runs', pathMatch: 'full' },
      // Wildcard catch-all for unknown backoffice sub-routes
      { path: '**', redirectTo: '', pathMatch: 'full' },
    ],
  },
];
