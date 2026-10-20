import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts on the ranking screen (e.g. promotion requirements).
 * The texts live in the `ranking.help.*` translation dictionaries.
 * The evidence behind each text is in `help-sources.ts`, which only the spec reads.
 */
export const RANKING_HELP_TOPICS: Readonly<Record<'promo', HelpTopic>> = {
  promo: {
    id: 'promo',
    titleKey: 'ranking.help.promo.title',
    stepKeys: ['ranking.help.promo.step1', 'ranking.help.promo.step2', 'ranking.help.promo.step3'],
  },
};
