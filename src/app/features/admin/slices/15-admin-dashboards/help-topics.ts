import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for the Admin Dashboards (HC-07):
 * - overview: Consolidates platform indicators across courses, users, and institutional economy.
 */
export const ADMIN_DASHBOARDS_HELP_TOPICS: Readonly<Record<'overview', HelpTopic>> = {
  overview: {
    id: 'overview',
    titleKey: 'admin.dashboards.help.overview.title',
    stepKeys: [
      'admin.dashboards.help.overview.step1',
      'admin.dashboards.help.overview.step2',
      'admin.dashboards.help.overview.step3',
    ],
  },
};
