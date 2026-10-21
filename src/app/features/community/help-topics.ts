import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Contextual help topics for the community screens.
 */
export const COMMUNITY_HELP_TOPICS: Readonly<
  Record<'community' | 'answers' | 'yourAnswer', HelpTopic>
> = {
  community: {
    id: 'community',
    titleKey: 'community.help.community.title',
    stepKeys: ['community.help.community.step1', 'community.help.community.step2'],
  },
  answers: {
    id: 'answers',
    titleKey: 'community.help.answers.title',
    stepKeys: ['community.help.answers.step1', 'community.help.answers.step2'],
  },
  yourAnswer: {
    id: 'yourAnswer',
    titleKey: 'community.help.yourAnswer.title',
    stepKeys: ['community.help.yourAnswer.step1', 'community.help.yourAnswer.step2'],
  },
};
