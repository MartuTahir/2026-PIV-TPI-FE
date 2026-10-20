import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for the AI consumption slice: contextual popovers next to screen headings.
 * Definitions are approved by the screen owner; evidence is kept in `help-sources.ts`.
 */
export const AI_CONSUMPTION_HELP_TOPICS: Readonly<Record<'estimated', HelpTopic>> = {
  estimated: {
    id: 'estimated',
    titleKey: 'admin.aiConsumption.help.estimated.title',
    stepKeys: [
      'admin.aiConsumption.help.estimated.step1',
      'admin.aiConsumption.help.estimated.step2',
    ],
  },
};
