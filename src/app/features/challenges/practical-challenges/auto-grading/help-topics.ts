import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the auto-grading ("Ejecución y límites") screen. The texts live in the
 * `autoGrading.help.*` dictionaries. A concept this feature does not own has no help here. The
 * evidence behind each text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const AUTO_GRADING_HELP_TOPICS: Readonly<Record<'profile' | 'image', HelpTopic>> = {
  profile: {
    id: 'profile',
    titleKey: 'autoGrading.help.profile.title',
    stepKeys: ['autoGrading.help.profile.step1', 'autoGrading.help.profile.step2'],
  },
  image: {
    id: 'image',
    titleKey: 'autoGrading.help.image.title',
    stepKeys: ['autoGrading.help.image.step1', 'autoGrading.help.image.step2'],
  },
};
