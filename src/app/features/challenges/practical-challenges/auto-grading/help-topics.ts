import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the auto-grading ("Ejecución y límites") screen. The texts live in the
 * `autoGrading.help.*` dictionaries. A concept this feature does not own has no help here. The
 * evidence behind each text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const AUTO_GRADING_HELP_TOPICS: Readonly<
  Record<'profile' | 'limits' | 'target' | 'dryRun', HelpTopic>
> = {
  profile: {
    id: 'profile',
    titleKey: 'autoGrading.help.profile.title',
    stepKeys: ['autoGrading.help.profile.step1', 'autoGrading.help.profile.step2'],
  },
  limits: {
    id: 'limits',
    titleKey: 'autoGrading.help.limits.title',
    stepKeys: ['autoGrading.help.limits.step1', 'autoGrading.help.limits.step2'],
  },
  target: {
    id: 'target',
    titleKey: 'autoGrading.help.target.title',
    stepKeys: [
      'autoGrading.help.target.step1',
      'autoGrading.help.target.step2',
      'autoGrading.help.target.step3',
    ],
  },
  dryRun: {
    id: 'dryRun',
    titleKey: 'autoGrading.help.dryRun.title',
    stepKeys: [
      'autoGrading.help.dryRun.step1',
      'autoGrading.help.dryRun.step2',
      'autoGrading.help.dryRun.step3',
    ],
  },
};
