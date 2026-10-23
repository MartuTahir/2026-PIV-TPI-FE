import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the alerts screen, one per tab, keyed by the tab it explains: the configured thresholds
 * and the alerts they trigger. The texts live in the `admin.alerts.help.*` dictionaries. The
 * duration of a threshold has no help yet: nothing on this screen sets it and the evaluation does
 * not use it. The evidence behind each text is in `help-sources.ts`, which only the spec reads, so
 * it does not travel in the bundle.
 */
export const ALERTS_HELP_TOPICS: Readonly<Record<'thresholds' | 'alerts', HelpTopic>> = {
  thresholds: {
    id: 'thresholds',
    titleKey: 'admin.alerts.help.thresholds.title',
    stepKeys: [
      'admin.alerts.help.thresholds.step1',
      'admin.alerts.help.thresholds.step2',
      'admin.alerts.help.thresholds.step3',
    ],
  },
  alerts: {
    id: 'alerts',
    titleKey: 'admin.alerts.help.alerts.title',
    stepKeys: [
      'admin.alerts.help.alerts.step1',
      'admin.alerts.help.alerts.step2',
      'admin.alerts.help.alerts.step3',
    ],
  },
};
