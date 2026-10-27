import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { I18nPort } from '../../core/i18n';
import { permissionGuard } from '../../core/guards/permission.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

import { unsavedSettingsGuard } from './slices/18-system-settings/data-access/unsaved-settings.guard';

// Final stub list agreed by the team: each owner only swaps the `loadComponent` of their own line.
export const ADMIN_ROUTES: Routes = [
  // Screens rendered outside the Backoffice shell. They are listed before it on purpose:
  // the shell's wildcard child would otherwise capture their paths.
  {
    path: 'notification-triggers',
    title: () => inject(I18nPort).t('breadcrumb.notificationTriggers'),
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
      // 04-parameter-history (ADMIN-only, as GET /parameters/{key}/history)
      {
        path: 'parameters/:key/history',
        canMatch: [permissionGuard('editGlobalConfig')],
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
      // 18-system-settings (HU19, ADMIN-only, as PUT /backoffice/system-settings/{key})
      {
        path: 'settings',
        canMatch: [permissionGuard('editGlobalConfig')],
        canDeactivate: [unsavedSettingsGuard],
        loadComponent: () =>
          import('./slices/18-system-settings/pages/system-settings-page/system-settings-page.component').then(
            m => m.SystemSettingsPageComponent,
          ),
      },
      // 11-admin-audit (ADMIN-only, as GET /backoffice/audit)
      {
        path: 'dashboards',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component').then(
            m => m.AdminDashboardsPageComponent,
          ),
      },
      {
        path: 'audit',
        canMatch: [permissionGuard('editGlobalConfig')],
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
      // 10-llm-models (ADMIN-only; models by function, llm-service /api/llm/model-assignments/**)
      {
        path: 'llm/models',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/10-llm-models/pages/llm-models-page/llm-models-page.component').then(
            m => m.LlmModelsPageComponent,
          ),
      },
      // 12-golden-set-cases (ADMIN-only): the institutional golden set, llm-service
      // /api/llm/admin/golden-sets. Under golden-set so the "Calibración" tab stays selected.
      {
        path: 'llm/golden-set/cases',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/12-golden-set-cases/pages/golden-set-cases-page/golden-set-cases-page.component').then(
            m => m.GoldenSetCasesPageComponent,
          ),
        data: { sectionTitle: 'Golden set institucional' },
      },
      {
        path: 'llm/golden-set/cases/:versionId',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/12-golden-set-cases/pages/golden-set-version-page/golden-set-version-page.component').then(
            m => m.GoldenSetVersionPageComponent,
          ),
        data: { sectionTitle: 'Versión del golden set institucional' },
      },
      {
        path: 'llm/golden-set/cases/:versionId/cases/:caseId',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/12-golden-set-cases/pages/golden-set-case-page/golden-set-case-page.component').then(
            m => m.GoldenSetCasePageComponent,
          ),
        data: { sectionTitle: 'Caso del golden set institucional' },
      },
      // 12-golden-set-profile (ADMIN-only; the admin picks the pair, T07 owns the profile)
      {
        path: 'llm/golden-set/profile',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component').then(
            m => m.GoldenSetProfilePageComponent,
          ),
        data: { sectionTitle: 'Perfil de calibración' },
      },
      // 13-golden-set-runs (ADMIN-only)
      {
        path: 'llm/golden-set/runs',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component').then(
            m => m.GoldenSetRunsPageComponent,
          ),
        data: { sectionTitle: 'Corridas del golden set' },
      },
      // 21-rubric-templates (ADMIN-only): institutional rubric templates, llm-service
      // /api/llm/admin/rubric-templates. Under golden-set so the "Calibración" tab stays selected.
      {
        path: 'llm/golden-set/rubric-templates',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/21-rubric-templates/pages/rubric-templates-page/rubric-templates-page.component').then(
            m => m.RubricTemplatesPageComponent,
          ),
        data: { sectionTitle: 'Plantillas de rúbrica' },
      },
      {
        path: 'llm/golden-set/rubric-templates/:id',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/21-rubric-templates/pages/rubric-template-editor-page/rubric-template-editor-page.component').then(
            m => m.RubricTemplateEditorPageComponent,
          ),
        data: { sectionTitle: 'Plantilla de rúbrica' },
      },
      // 17-ai-consumption (ADMIN-only; T07 llm-service under /api/llm/admin/**): the screens of the
      // "Consumo de IA" group. Each owner swaps the placeholder of their own line.
      {
        path: 'ai-consumption',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component').then(
            m => m.AiConsumptionSummaryComponent,
          ),
        data: { sectionTitle: 'Resumen' },
      },
      {
        path: 'ai-consumption/providers',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component').then(
            m => m.ConsumptionProvidersPageComponent,
          ),
        data: { sectionTitle: 'Saldo por proveedor' },
      },
      {
        path: 'ai-consumption/domains/:domain',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component').then(
            m => m.DomainDetailPageComponent,
          ),
        data: { sectionTitle: 'Detalle de la funcionalidad' },
      },
      {
        path: 'ai-consumption/domains',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component').then(
            m => m.DomainsRankingPageComponent,
          ),
        data: { sectionTitle: 'Funcionalidades' },
      },
      {
        path: 'ai-consumption/timeseries',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component').then(
            m => m.AiConsumptionTimeseriesPageComponent,
          ),
        data: { sectionTitle: 'Evolución del costo' },
      },
      {
        path: 'ai-consumption/users/course/:courseId',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-credits-course-page/ai-credits-course-page.component').then(
            m => m.AiCreditsCoursePageComponent,
          ),
        data: { sectionTitle: 'Consumo del curso', usageDetail: true },
      },
      {
        path: 'ai-consumption/users',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component').then(
            m => m.AiConsumptionUsersPageComponent,
          ),
        data: { sectionTitle: 'Consumo por curso' },
      },
      {
        path: 'ai-consumption/systems',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-systems-page/ai-consumption-systems-page.component').then(
            m => m.AiConsumptionSystemsPageComponent,
          ),
        data: { sectionTitle: 'Sistemas' },
      },
      {
        path: 'ai-consumption/credits',
        canMatch: [permissionGuard('editGlobalConfig')],
        canDeactivate: [unsavedChangesGuard],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () =>
          import('./slices/17-ai-consumption/pages/ai-credits-course-page/ai-credits-course-page.component').then(
            m => m.AiCreditsCoursePageComponent,
          ),
        data: { sectionTitle: 'Créditos' },
      },
      // 06-ingestion-monitor (ADMIN-only, as /backoffice/reports/health and /ingestion). The events
      // of one source have their own path, so the breadcrumb is the way back to the overview.
      {
        path: 'ingestion/:team',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
            m => m.IngestionMonitorPageComponent,
          ),
      },
      {
        path: 'ingestion',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
            m => m.IngestionMonitorPageComponent,
          ),
      },
      // 16-teacher-panel (HU12). Its own capability, `viewTeacherPanel`: the backend serves ADMIN and
      // PROFESSOR (own course), but /admin only lets ADMIN and GESTOR in, so for now it is ADMIN only.
      // `reports/teacher` has no course yet: the page asks for it, then goes to the next path.
      {
        path: 'reports/teacher',
        canMatch: [permissionGuard('viewTeacherPanel')],
        loadComponent: () =>
          import('./slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
      },
      {
        path: 'reports/teacher/:courseId',
        canMatch: [permissionGuard('viewTeacherPanel')],
        loadComponent: () =>
          import('./slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
      },
      // 15-kpi-dashboard (HU13, ADMIN-only platform view)
      {
        path: 'reports/kpis',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component').then(
            m => m.KpiDashboardPageComponent,
          ),
      },
      // 15-report-builder (US-15 phase 2). The backend serves ADMIN and PROFESSOR, but /admin only
      // lets ADMIN and GESTOR in, so until reports get their own module this keeps the GESTOR out.
      {
        path: 'reports/builder',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/15-report-builder/pages/report-builder-page/report-builder-page.component').then(
            m => m.ReportBuilderPageComponent,
          ),
      },
      // 14-alerts (HU14 / 14-T3): alert thresholds and active alerts monitoring (ADMIN-only)
      {
        path: 'alerts',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: () =>
          import('./slices/14-alerts/pages/alerts-page/alerts-page.component').then(
            m => m.AlertsPageComponent,
          ),
        data: { sectionTitle: 'Alertas' },
      },
      // 18-legal-terms: publish/schedule terms-of-service versions. ADMIN only — a
      // GESTOR has no access at all here (DEC-T07), unlike most other /admin routes.
      {
        path: 'legal/terms',
        canMatch: [permissionGuard('manageTerms')],
        loadComponent: () =>
          import('./slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component').then(
            m => m.LegalTermsPageComponent,
          ),
        data: { sectionTitle: 'Términos y condiciones' },
      },
      // Account screens live inside the shell so the Backoffice navigation stays visible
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
          import('./pages/user-role-page/user-role-page.component').then(
            m => m.UserRolePageComponent,
          ),
      },
      {
        path: 'whitelist',
        loadComponent: () =>
          import('./pages/whitelist-admin-page/whitelist-admin-page.component').then(
            m => m.WhitelistAdminPageComponent,
          ),
      },
      // Legacy paths kept as redirects to their new locations
      { path: 'llm-providers', redirectTo: 'llm/providers', pathMatch: 'full' },
      { path: 'calibration', redirectTo: 'llm/golden-set/runs', pathMatch: 'full' },
      // Accounts live on the single users list now; /admin/admins is a legacy deep link
      { path: 'admins', redirectTo: 'users', pathMatch: 'full' },
      // Deleting a user happens in a modal on the list now
      { path: 'users/:id/delete', redirectTo: 'users', pathMatch: 'full' },
      // Wildcard catch-all for unknown backoffice sub-routes
      { path: '**', redirectTo: '', pathMatch: 'full' },
    ],
  },
];
