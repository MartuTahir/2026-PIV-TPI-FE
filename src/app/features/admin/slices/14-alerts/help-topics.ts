import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the monitoring alerts and thresholds screen, beside each heading.
 * The texts live in the `admin.alerts.help.*` dictionaries.
 * Only what the platform does today is said.
 * The evidence behind each text is in `help-sources.ts`, which only the spec reads.
 */
export const ALERTS_HELP_TOPICS: Readonly<Record<'overview', HelpTopic>> = {
  overview: {
    id: 'overview',
    titleKey: 'admin.alerts.help.overview.title',
    stepKeys: [
      'admin.alerts.help.overview.step1',
      'admin.alerts.help.overview.step2',
      'admin.alerts.help.overview.step3',
    ],
  },
};
