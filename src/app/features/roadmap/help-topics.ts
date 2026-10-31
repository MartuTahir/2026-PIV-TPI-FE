import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Help for roadmap concepts; evidence is kept outside the student bundle in help-sources.ts. */
export const ROADMAP_HELP_TOPICS: Readonly<Record<'nodeName', HelpTopic>> = {
  nodeName: {
    id: 'nodeName',
    titleKey: 'roadmap.help.nodeName.title',
    stepKeys: [
      'roadmap.help.nodeName.step1',
      'roadmap.help.nodeName.step2',
      'roadmap.help.nodeName.step3',
    ],
  },
};
