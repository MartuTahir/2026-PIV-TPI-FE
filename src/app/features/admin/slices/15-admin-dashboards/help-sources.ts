import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ADMIN_DASHBOARDS_HELP_TOPICS } from './help-topics';

/** Service coordinating course metrics, user metrics and accounting balances. */
const DASHBOARD_SERVICE =
  '2026-PIV-TPI-FE@develop:src/app/features/admin/slices/15-admin-dashboards/data-access/admin-dashboards.service.ts';

/** Main template with header title, tabs, and date filters. */
const DASHBOARD_PAGE =
  '2026-PIV-TPI-FE@develop:src/app/features/admin/slices/15-admin-dashboards/pages/admin-dashboards-page/admin-dashboards-page.component.html';

/** Approved by user in design alignment. */
const OWNER = 'defined by Luciano Paz (Group 06, Architect), 2026-10-26';

/**
 * Evidence behind the text of each help topic in Admin Dashboards.
 * Only tests read this file to ensure zero bundle overhead.
 */
export const ADMIN_DASHBOARDS_HELP_SOURCES: Readonly<
  Record<keyof typeof ADMIN_DASHBOARDS_HELP_TOPICS, HelpSources>
> = {
  overview: [`${DASHBOARD_PAGE} (L1-16)`, `${DASHBOARD_SERVICE} (L1-85)`, OWNER],
};
