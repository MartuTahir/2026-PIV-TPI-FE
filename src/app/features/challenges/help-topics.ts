import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept on the challenge screens. The texts live in the `challenges.help.*`
 * dictionaries. The evidence behind each text is in `help-sources.ts`, which only the spec reads, so
 * it does not travel in the bundle.
 */
export const CHALLENGES_HELP_TOPICS: Readonly<Record<'studentAttempts', HelpTopic>> = {
  studentAttempts: {
    id: 'studentAttempts',
    titleKey: 'challenges.help.studentAttempts.title',
    stepKeys: [
      'challenges.help.studentAttempts.step1',
      'challenges.help.studentAttempts.step2',
      'challenges.help.studentAttempts.step3',
    ],
  },
};
