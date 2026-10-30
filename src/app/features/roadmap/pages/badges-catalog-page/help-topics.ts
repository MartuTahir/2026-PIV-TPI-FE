import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/** Contextual help for the editable badges in the course catalog. */
export const BADGES_CATALOG_HELP_TOPICS: Readonly<Record<'teacherBadge', HelpTopic>> = {
  teacherBadge: {
    id: 'teacherBadge',
    titleKey: 'badges.catalog.help.teacherBadge.title',
    stepKeys: ['badges.catalog.help.teacherBadge.step1'],
  },
};
