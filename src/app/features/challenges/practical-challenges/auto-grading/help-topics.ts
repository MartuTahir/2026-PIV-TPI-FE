import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/** Concepts of the auto-grading screen that have a help. */
type AutoGradingHelpTopicId =
  'profile' | 'tests' | 'scoring' | 'visibility' | 'id' | 'classMethods';

/**
 * Help of each concept of the auto-grading screen ("Ejecución y límites" and "2. Pruebas"). The
 * texts live in the `autoGrading.help.*` dictionaries. A concept this feature does not own has no
 * help here. The evidence behind each text is in `help-sources.ts`, which only the spec reads, so
 * it does not travel in the bundle.
 */
export const AUTO_GRADING_HELP_TOPICS: Readonly<Record<AutoGradingHelpTopicId, HelpTopic>> = {
  profile: {
    id: 'profile',
    titleKey: 'autoGrading.help.profile.title',
    stepKeys: ['autoGrading.help.profile.step1', 'autoGrading.help.profile.step2'],
  },
  tests: {
    id: 'tests',
    titleKey: 'autoGrading.help.tests.title',
    stepKeys: [
      'autoGrading.help.tests.step1',
      'autoGrading.help.tests.step2',
      'autoGrading.help.tests.step3',
    ],
  },
  scoring: {
    id: 'scoring',
    titleKey: 'autoGrading.help.scoring.title',
    stepKeys: [
      'autoGrading.help.scoring.step1',
      'autoGrading.help.scoring.step2',
      'autoGrading.help.scoring.step3',
    ],
  },
  visibility: {
    id: 'visibility',
    titleKey: 'autoGrading.help.visibility.title',
    stepKeys: ['autoGrading.help.visibility.step1', 'autoGrading.help.visibility.step2'],
  },
  id: {
    id: 'id',
    titleKey: 'autoGrading.help.id.title',
    stepKeys: ['autoGrading.help.id.step1', 'autoGrading.help.id.step2'],
  },
  classMethods: {
    id: 'classMethods',
    titleKey: 'autoGrading.help.classMethods.title',
    stepKeys: [
      'autoGrading.help.classMethods.step1',
      'autoGrading.help.classMethods.step2',
      'autoGrading.help.classMethods.step3',
    ],
  },
};
