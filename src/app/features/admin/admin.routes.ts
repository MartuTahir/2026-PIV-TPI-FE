import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { permissionGuard } from '../../core/guards/permission.guard';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

import {
  platformAuthoringScope,
  platformCalibrationScope,
} from './slices/22-institutional-calibration/data-access/platform-authoring-scope';
import { withI18n } from '../../core/i18n/with-i18n';
import { adminToAcademicSummaryGuard } from './slices/16-teacher-panel/teacher-panel.routes';

// Final stub list agreed by the team: each owner only swaps the `loadComponent` of their own line.
export const ADMIN_ROUTES: Routes = [
  // Screens rendered outside the Backoffice shell. They are listed before it on purpose:
  // the shell's wildcard child would otherwise capture their paths.
  {
    path: 'notification-triggers',
    title: () => inject(I18nPort).t('breadcrumb.notificationTriggers'),
    // notifications-service asks notifications.triggers.write, which only the platform pack holds:
    // an organization account would open the screen and get 403 on every call.
    canMatch: [permissionGuard('manageNotificationTriggers')],
    loadComponent: withI18n(['admin'], () =>
      import('./pages/trigger-catalog-page/trigger-catalog-page.component').then(
        m => m.TriggerCatalogPageComponent,
      ),
    ),
  },
  // Backoffice (Tema 12) screens share this layout, which shows the ErrorApi notifications.
  {
    path: '',
    loadComponent: withI18n(['admin'], () =>
      import('./slices/08-resilience-error-api/backoffice-shell.component').then(
        m => m.BackofficeShellComponent,
      ),
    ),
    children: [
      // 07-admin-dashboard-shell
      {
        path: '',
        loadComponent: withI18n(['admin', 'courses', 'courses-misc', 'dashboard-home'], () =>
          import('./slices/07-admin-dashboard-shell/admin-dashboard-home.component').then(
            m => m.AdminDashboardHomeComponent,
          ),
        ),
      },
      // 04-parameter-history (ADMIN-only, as GET /parameters/{key}/history)
      {
        path: 'parameters/:key/history',
        canMatch: [permissionGuard('readParameters')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component').then(
            m => m.ParameterHistoryPageComponent,
          ),
        ),
      },
      // 01-parameters-catalog (editing global configuration is ADMIN-only)
      {
        path: 'parameters',
        canMatch: [permissionGuard('readParameters')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component').then(
            m => m.ParameterCatalogPageComponent,
          ),
        ),
      },
      // 18-system-settings (HU19, ADMIN-only, as PUT /backoffice/system-settings/{key}).
      // The organization Git grant (`backoffice.git.write`) opens the same screen with only its
      // fieldset visible; the SYS write still owns every other section.
      {
        path: 'settings',
        canMatch: [permissionGuard('openSystemSettings')],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/18-system-settings/pages/system-settings-page/system-settings-page.component').then(
            m => m.SystemSettingsPageComponent,
          ),
        ),
      },
      {
        path: 'dashboards',
        canMatch: [permissionGuard('editGlobalConfig')],
        loadComponent: withI18n(['admin', 'dashboards'], () =>
          import('./slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component').then(
            m => m.AdminDashboardsPageComponent,
          ),
        ),
      },
      // The audit is the organization's (GET /backoffice/audit needs the organization context and the
      // `backoffice.audit.read` permission); a platform session sees an explanation instead.
      {
        path: 'audit',
        canMatch: [permissionGuard('readAdministrativeAudit')],
        loadComponent: withI18n(['accounting', 'admin'], () =>
          import('./slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component').then(
            m => m.AdminAuditPageComponent,
          ),
        ),
      },
      // 09-llm-providers (editing global configuration is ADMIN-only)
      {
        path: 'llm/providers',
        canMatch: [permissionGuard('viewAiProviders')],
        loadComponent: withI18n(['admin', 'courses'], () =>
          import('./slices/09-llm-providers/pages/llm-providers-page/llm-providers-page.component').then(
            m => m.LlmProvidersPageComponent,
          ),
        ),
      },
      // 10-llm-models (ADMIN-only; models by function, llm-service /api/llm/model-assignments/**)
      {
        path: 'llm/models/:function',
        // The function crumb comes from the page, after the section: Models LLM > <function>.
        data: { breadcrumbHidden: true },
        title: route =>
          inject(I18nPort).t(
            `admin.llm.functions.${route.paramMap.get('function')?.toUpperCase().replaceAll('-', '_')}.name`,
          ),
        canMatch: [permissionGuard('viewAiModels')],
        // The tabs and the function switch change only params: the guard must ask on them too, or
        // the unsaved edits of the Configuración tab would vanish with it.
        canDeactivate: [unsavedChangesGuard],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: () =>
          import('./slices/10-llm-models/pages/llm-function-page/llm-function-page.component').then(
            m => m.LlmFunctionPageComponent,
          ),
      },
      {
        path: 'llm/models',
        canMatch: [permissionGuard('viewAiModels')],
        loadComponent: withI18n(['admin', 'courses'], () =>
          import('./slices/10-llm-models/pages/llm-models-page/llm-models-page.component').then(
            m => m.LlmModelsPageComponent,
          ),
        ),
      },
      // 10-llm-models: the organization's switch, providers and catalog of student keys.
      {
        path: 'llm/student-keys',
        canMatch: [permissionGuard('viewAiModels')],
        loadComponent: () =>
          import('./slices/10-llm-models/pages/student-keys-page/student-keys-page.component').then(
            m => m.StudentKeysPageComponent,
          ),
      },
      // 22-institutional-calibration (ADMIN-only): the single "Calibración" tab, the teacher's hub
      // and launch over the platform scope. "Lanzar calibración" saves the profile (template and
      // golden set) when it changed and starts the run with the chosen model as `deployment_id`;
      // the global calibration target is never changed from here.
      {
        path: 'llm/golden-set',
        pathMatch: 'full',
        canMatch: [permissionGuard('viewAiCalibration')],
        providers: [platformCalibrationScope()],
        loadComponent: withI18n(
          ['admin', 'calibration', 'challenges-misc', 'courses', 'rubric-authoring'],
          () =>
            import('../course-calibration/pages/calibration-hub-page/calibration-hub-page.component').then(
              m => m.CalibrationHubPageComponent,
            ),
        ),
      },
      {
        path: 'llm/golden-set/launch',
        canMatch: [permissionGuard('viewAiCalibration')],
        canDeactivate: [unsavedChangesGuard],
        providers: [platformCalibrationScope()],
        loadComponent: withI18n(['admin', 'calibration', 'courses'], () =>
          import('../course-calibration/pages/launch-calibration-page/launch-calibration-page.component').then(
            m => m.LaunchCalibrationPageComponent,
          ),
        ),
      },
      // The teacher's creation flow and new test cases, over the platform authoring (llm-service
      // P8): the rubric is the institutional template that every course is offered.
      {
        path: 'llm/golden-set/create',
        // Confirming also starts the calibration, so both capabilities are needed.
        canMatch: [
          permissionGuard('authorInstitutionalRubric'),
          permissionGuard('startInstitutionalCalibration'),
        ],
        canDeactivate: [unsavedChangesGuard],
        providers: [platformAuthoringScope()],
        loadComponent: withI18n(
          ['calibration', 'challenges-misc', 'courses', 'rubric-authoring'],
          () =>
            import('../course-calibration/pages/authoring-flow-page/authoring-flow-page.component').then(
              m => m.AuthoringFlowPageComponent,
            ),
        ),
      },
      {
        path: 'llm/golden-set/new-cases',
        canMatch: [
          permissionGuard('authorInstitutionalRubric'),
          permissionGuard('startInstitutionalCalibration'),
        ],
        providers: [platformAuthoringScope()],
        loadComponent: withI18n(
          ['calibration', 'challenges-misc', 'courses', 'rubric-authoring'],
          () =>
            import('../course-calibration/pages/new-cases-page/new-cases-page.component').then(
              m => m.NewCasesPageComponent,
            ),
        ),
      },
      { path: 'llm/golden-set/profile', redirectTo: 'llm/golden-set', pathMatch: 'full' },
      { path: 'llm/golden-set/runs', redirectTo: 'llm/golden-set/launch', pathMatch: 'full' },
      // The test cases and rubric templates screens were removed: old links land on the hub.
      { path: 'llm/golden-set/cases', redirectTo: 'llm/golden-set', pathMatch: 'full' },
      { path: 'llm/golden-set/cases/:versionId', redirectTo: 'llm/golden-set', pathMatch: 'full' },
      {
        path: 'llm/golden-set/cases/:versionId/cases/:caseId',
        redirectTo: 'llm/golden-set',
        pathMatch: 'full',
      },
      { path: 'llm/golden-set/rubric-templates', redirectTo: 'llm/golden-set', pathMatch: 'full' },
      {
        path: 'llm/golden-set/rubric-templates/:id',
        redirectTo: 'llm/golden-set',
        pathMatch: 'full',
      },
      // 17-ai-consumption (ADMIN-only; T07 llm-service under /api/llm/admin/**): the screens of the
      // "Consumo de IA" group. Each owner swaps the placeholder of their own line.
      {
        path: 'ai-consumption',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component').then(
            m => m.AiConsumptionSummaryComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/providers',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component').then(
            m => m.ConsumptionProvidersPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/domains/:domain',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component').then(
            m => m.DomainDetailPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/domains',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component').then(
            m => m.DomainsRankingPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/timeseries',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component').then(
            m => m.AiConsumptionTimeseriesPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/users/course/:courseId',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin', 'courses-misc'], () =>
          import('./slices/17-ai-consumption/pages/ai-credits-course-page/ai-credits-course-page.component').then(
            m => m.AiCreditsCoursePageComponent,
          ),
        ),
        data: { usageDetail: true },
      },
      {
        path: 'ai-consumption/users',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component').then(
            m => m.AiConsumptionUsersPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/systems',
        canMatch: [permissionGuard('viewAiConsumption')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/17-ai-consumption/pages/ai-consumption-systems-page/ai-consumption-systems-page.component').then(
            m => m.AiConsumptionSystemsPageComponent,
          ),
        ),
      },
      {
        path: 'ai-consumption/credits',
        canMatch: [permissionGuard('viewAiConsumption')],
        canDeactivate: [unsavedChangesGuard],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
        loadComponent: withI18n(['admin', 'courses-misc'], () =>
          import('./slices/17-ai-consumption/pages/ai-credits-course-page/ai-credits-course-page.component').then(
            m => m.AiCreditsCoursePageComponent,
          ),
        ),
      },
      // 06-ingestion-monitor (backoffice.ingestion.read): the Backoffice serves it to organization
      // admins and scopes failures and events to their organization. The events of one source have
      // their own path.
      {
        path: 'ingestion/:team',
        canMatch: [permissionGuard('followSourcesFreshness')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
            m => m.IngestionMonitorPageComponent,
          ),
        ),
      },
      {
        path: 'ingestion',
        canMatch: [permissionGuard('followSourcesFreshness')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component').then(
            m => m.IngestionMonitorPageComponent,
          ),
        ),
      },
      // 16-teacher-panel (HU12), a screen of the course staff (PROFESSOR, GESTOR), never of the
      // ADMIN (`openTeacherPanel` is closed to its role): an ADMIN that follows an old link lands on
      // the academic summary of that course. `backoffice.reports.read` grants the screen of a
      // course; T02 verifies cohort membership for each request. `reports/teacher` asks for the
      // course, then goes to the next path.
      {
        path: 'reports/teacher',
        canMatch: [adminToAcademicSummaryGuard, permissionGuard('openTeacherPanel')],
        loadComponent: withI18n(['admin', 'dashboards'], () =>
          import('./slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
        ),
      },
      {
        path: 'reports/teacher/:courseId',
        // The entry too: it is what keeps the ADMIN out of the panel, whose course code it holds.
        canMatch: [
          adminToAcademicSummaryGuard,
          permissionGuard('openTeacherPanel'),
          permissionGuard('viewTeacherPanel'),
        ],
        loadComponent: withI18n(['admin', 'dashboards'], () =>
          import('./slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
        ),
      },
      // 22-academic-summary: consolidated course indicators for the ADMIN, who reads its courses
      // here instead of in the teacher panel.
      {
        path: 'reports/academic-summary',
        canMatch: [permissionGuard('viewAcademicSummary')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/22-academic-summary/pages/academic-summary-page/academic-summary-page.component').then(
            m => m.AcademicSummaryPageComponent,
          ),
        ),
      },
      // 15-kpi-dashboard (HU13, ADMIN-only platform view)
      {
        path: 'reports/kpis',
        canMatch: [permissionGuard('viewPlatformKpis')],
        loadComponent: withI18n(['admin', 'dashboards'], () =>
          import('./slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component').then(
            m => m.KpiDashboardPageComponent,
          ),
        ),
      },
      // 15-report-builder (US-15 phase 2). The backend serves ADMIN and PROFESSOR, but /admin only
      // lets ADMIN and GESTOR in, so until reports get their own module this keeps the GESTOR out.
      {
        path: 'reports/builder',
        canMatch: [permissionGuard('useReportBuilder')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/15-report-builder/pages/report-builder-page/report-builder-page.component').then(
            m => m.ReportBuilderPageComponent,
          ),
        ),
      },
      // 14-alerts (HU14 / 14-T3): alert thresholds and active alerts monitoring (ADMIN-only)
      {
        path: 'alerts',
        canMatch: [permissionGuard('manageAlertThresholds')],
        loadComponent: withI18n(['admin'], () =>
          import('./slices/14-alerts/pages/alerts-page/alerts-page.component').then(
            m => m.AlertsPageComponent,
          ),
        ),
      },
      // Account screens live inside the shell so the Backoffice navigation stays visible
      {
        path: 'users',
        canMatch: [permissionGuard('readUsers')],
        loadComponent: withI18n(['admin'], () =>
          import('./pages/users-list-page/users-list-page.component').then(
            m => m.UsersListPageComponent,
          ),
        ),
      },
      {
        path: 'users/new',
        canMatch: [permissionGuard('createUsers')],
        loadComponent: withI18n(['admin'], () =>
          import('./pages/user-create-page/user-create-page.component').then(
            m => m.UserCreatePageComponent,
          ),
        ),
      },
      {
        path: 'users/:id/role',
        canMatch: [permissionGuard('manageUserRoles')],
        loadComponent: withI18n(['admin'], () =>
          import('./pages/user-role-page/user-role-page.component').then(
            m => m.UserRolePageComponent,
          ),
        ),
      },
      {
        path: 'users/:id/access',
        title: () => inject(I18nPort).t('organization.permissions.accountTitle'),
        canMatch: [permissionGuard('readOrganizationAccess')],
        loadComponent: withI18n(['organization'], () =>
          import('../organization/pages/account-access-page/account-access-page.component').then(
            m => m.AccountAccessPageComponent,
          ),
        ),
        data: { scope: 'organization' },
      },
      {
        path: 'organization',
        title: () => inject(I18nPort).t('organization.domains.title'),
        canMatch: [permissionGuard('readOrganizationEmailDomains')],
        loadComponent: withI18n(['organization'], () =>
          import('../organization/pages/organization-domains-page/organization-domains-page.component').then(
            m => m.OrganizationDomainsPageComponent,
          ),
        ),
      },
      {
        path: 'permissions',
        title: () => inject(I18nPort).t('organization.permissions.title'),
        canMatch: [permissionGuard('readOrganizationPacks')],
        loadComponent: withI18n(['organization'], () =>
          import('../organization/pages/permissions-admin-page/permissions-admin-page.component').then(
            m => m.PermissionsAdminPageComponent,
          ),
        ),
        data: { scope: 'organization' },
      },
      {
        path: 'whitelist',
        canMatch: [permissionGuard('manageWhitelist')],
        loadComponent: withI18n(['admin'], () =>
          import('./pages/whitelist-admin-page/whitelist-admin-page.component').then(
            m => m.WhitelistAdminPageComponent,
          ),
        ),
      },
      // Legacy paths kept as redirects to their new locations
      { path: 'llm-providers', redirectTo: 'llm/providers', pathMatch: 'full' },
      { path: 'calibration', redirectTo: 'llm/golden-set', pathMatch: 'full' },
      // Accounts live on the single users list now; /admin/admins is a legacy deep link
      { path: 'admins', redirectTo: 'users', pathMatch: 'full' },
      // Deleting a user happens in a modal on the list now
      { path: 'users/:id/delete', redirectTo: 'users', pathMatch: 'full' },
      // The terms are platform-wide now: an old link or bookmark lands on the platform screen
      { path: 'legal/terms', redirectTo: '/platform/legal/terms', pathMatch: 'full' },
      // Wildcard catch-all for unknown backoffice sub-routes
      { path: '**', redirectTo: '', pathMatch: 'full' },
    ],
  },
];
