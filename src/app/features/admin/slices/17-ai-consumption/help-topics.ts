import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the AI consumption screens, beside each heading. The texts live in the
 * `admin.aiConsumption.help.*` dictionaries. Only what the platform does today is said. The
 * evidence behind each text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const AI_CONSUMPTION_HELP_TOPICS: Readonly<Record<'estimatedAmounts', HelpTopic>> = {
  estimatedAmounts: {
    id: 'estimatedAmounts',
    titleKey: 'admin.aiConsumption.help.estimatedAmounts.title',
    stepKeys: [
      'admin.aiConsumption.help.estimatedAmounts.step1',
      'admin.aiConsumption.help.estimatedAmounts.step2',
    ],
  },
};
