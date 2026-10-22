import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the AI consumption screens, beside each heading. The texts live in the
 * `admin.aiConsumption.help.*` dictionaries. Only what the platform does today is said. The
 * evidence behind each text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 *
 * `monthSummary`, `monthMetrics`, `ceilingUsage` and `providersBalance` are the ones of the month
 * summary: the page heading and the three blocks under it. `estimatedAmounts` is the one of the
 * providers screen.
 */
export const AI_CONSUMPTION_HELP_TOPICS: Readonly<
  Record<
    'estimatedAmounts' | 'monthSummary' | 'monthMetrics' | 'ceilingUsage' | 'providersBalance',
    HelpTopic
  >
> = {
  estimatedAmounts: {
    id: 'estimatedAmounts',
    titleKey: 'admin.aiConsumption.help.estimatedAmounts.title',
    stepKeys: [
      'admin.aiConsumption.help.estimatedAmounts.step1',
      'admin.aiConsumption.help.estimatedAmounts.step2',
    ],
  },
  monthSummary: {
    id: 'monthSummary',
    titleKey: 'admin.aiConsumption.help.monthSummary.title',
    stepKeys: [
      'admin.aiConsumption.help.monthSummary.step1',
      'admin.aiConsumption.help.monthSummary.step2',
      'admin.aiConsumption.help.monthSummary.step3',
    ],
  },
  monthMetrics: {
    id: 'monthMetrics',
    titleKey: 'admin.aiConsumption.help.monthMetrics.title',
    stepKeys: [
      'admin.aiConsumption.help.monthMetrics.step1',
      'admin.aiConsumption.help.monthMetrics.step2',
      'admin.aiConsumption.help.monthMetrics.step3',
    ],
  },
  ceilingUsage: {
    id: 'ceilingUsage',
    titleKey: 'admin.aiConsumption.help.ceilingUsage.title',
    stepKeys: [
      'admin.aiConsumption.help.ceilingUsage.step1',
      'admin.aiConsumption.help.ceilingUsage.step2',
      'admin.aiConsumption.help.ceilingUsage.step3',
    ],
  },
  providersBalance: {
    id: 'providersBalance',
    titleKey: 'admin.aiConsumption.help.providersBalance.title',
    stepKeys: [
      'admin.aiConsumption.help.providersBalance.step1',
      'admin.aiConsumption.help.providersBalance.step2',
      'admin.aiConsumption.help.providersBalance.step3',
    ],
  },
};
