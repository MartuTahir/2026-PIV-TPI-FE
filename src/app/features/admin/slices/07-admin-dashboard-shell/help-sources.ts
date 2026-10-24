import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ADMIN_DASHBOARD_HELP_TOPICS } from './help-topics';

/** Slice path of the dashboard shell. */
const SLICE = '2026-PIV-TPI-FE:src/app/features/admin/slices/07-admin-dashboard-shell';

/** Admin dashboard home component. */
const DASHBOARD_HOME = `${SLICE}/admin-dashboard-home.component.ts`;

/** Teacher panel service for student academic risk. */
const TEACHER_SERVICE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/16-teacher-panel/data-access/teacher-panel.service.ts';

/** Attention items builder. */
const ATTENTION_QUEUE = `${SLICE}/data-access/attention.ts`;

/** Admin audit service. */
const AUDIT_SERVICE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/11-admin-audit/data-access/admin-audit.service.ts';

/** KPI dashboard service for CSAT metrics. */
const KPI_SERVICE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/15-kpi-dashboard/data-access/kpi-dashboard.service.ts';

/** Backoffice ingestion status service. */
const STATUS_SERVICE = `${SLICE}/data-access/backoffice-status.service.ts`;

/** Approved reviewer following backoffice guide. */
const OWNER = 'defined by Luciano Paz (Group 06, Backoffice), 2026-10-24';

export const ADMIN_DASHBOARD_HELP_SOURCES: Readonly<
  Record<keyof typeof ADMIN_DASHBOARD_HELP_TOPICS, HelpSources>
> = {
  academicRisk: [
    `${TEACHER_SERVICE} (L44-48, L95-120)`,
    `${DASHBOARD_HOME} (L72-80, L148-160)`,
    OWNER,
  ],
  attentionQueue: [`${ATTENTION_QUEUE} (L80-140)`, `${DASHBOARD_HOME} (L90-108)`, OWNER],
  recentChanges: [`${AUDIT_SERVICE} (L37-41)`, `${DASHBOARD_HOME} (L110-144)`, OWNER],
  courseSatisfaction: [`${KPI_SERVICE} (L41-43)`, `${DASHBOARD_HOME} (L273-320)`, OWNER],
  dataFreshness: [`${STATUS_SERVICE} (L50-54)`, `${DASHBOARD_HOME} (L321-370)`, OWNER],
};
