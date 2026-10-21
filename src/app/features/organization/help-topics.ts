import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Approved contextual help for organization access administration. */
export const ORGANIZATION_HELP_TOPICS: Readonly<Record<'accessExceptions', HelpTopic>> = {
  accessExceptions: {
    id: 'accessExceptions',
    titleKey: 'organization.permissions.help.accessExceptions.title',
    stepKeys: ['organization.permissions.help.accessExceptions.step1'],
  },
};
