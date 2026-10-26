import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the roadmap node rows. The texts live in the `roadmapNodes.help.*`
 * dictionaries; the evidence behind each one is in `help-sources.ts`, which only the spec reads, so
 * it does not travel in the bundle.
 */
export const ROADMAP_HELP_TOPICS: Readonly<Record<'editQuestions', HelpTopic>> = {
  editQuestions: {
    id: 'editQuestions',
    titleKey: 'roadmapNodes.help.editQuestions.title',
    stepKeys: [
      'roadmapNodes.help.editQuestions.step1',
      'roadmapNodes.help.editQuestions.step2',
      'roadmapNodes.help.editQuestions.step3',
    ],
  },
};
