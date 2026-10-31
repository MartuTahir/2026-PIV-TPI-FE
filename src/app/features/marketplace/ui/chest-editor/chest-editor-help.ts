import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts explained in the chest editor wizard.
 * Texts live in `marketplace.chests.editor.help.*` translation dictionaries.
 */
export const CHEST_EDITOR_HELP_TOPICS = {
  showProbabilities: {
    id: 'showProbabilities',
    titleKey: 'marketplace.chests.editor.help.showProbabilities.title',
    stepKeys: [
      'marketplace.chests.editor.help.showProbabilities.step1',
      'marketplace.chests.editor.help.showProbabilities.step2',
    ],
  },
} as const satisfies Record<string, HelpTopic>;
