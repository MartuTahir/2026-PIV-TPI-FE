import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Contextual help topics for the community screens.
 */
export const COMMUNITY_HELP_TOPICS: Readonly<Record<'community' | 'moderators', HelpTopic>> = {
  community: {
    id: 'community',
    titleKey: 'community.help.community.title',
    stepKeys: ['community.help.community.step1', 'community.help.community.step2'],
  },
  moderators: {
    id: 'moderators',
    titleKey: 'community.help.moderators.title',
    stepKeys: [
      'community.help.moderators.step1',
      'community.help.moderators.step2',
      'community.help.moderators.step3',
    ],
  },
};
