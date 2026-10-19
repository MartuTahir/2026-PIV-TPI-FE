import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Contextual help topics for the community screens.
 */
export const COMMUNITY_HELP_TOPICS: Readonly<Record<'community', HelpTopic>> = {
  community: {
    id: 'community',
    titleKey: 'community.help.community.title',
    stepKeys: ['community.help.community.step1', 'community.help.community.step2'],
  },
};
