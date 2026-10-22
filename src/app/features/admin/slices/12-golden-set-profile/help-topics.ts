import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the institutional calibration profile screen, beside its heading. The texts live in the
 * `admin.calibration.help.*` dictionaries. Only what the platform does today is said. The evidence
 * behind each text is in `help-sources.ts`, which only the spec reads, so it does not travel in
 * the bundle.
 */
export const GOLDEN_SET_PROFILE_HELP_TOPICS: Readonly<Record<'institutionalProfile', HelpTopic>> = {
  institutionalProfile: {
    id: 'institutionalProfile',
    titleKey: 'admin.calibration.help.institutionalProfile.title',
    stepKeys: [
      'admin.calibration.help.institutionalProfile.step1',
      'admin.calibration.help.institutionalProfile.step2',
      'admin.calibration.help.institutionalProfile.step3',
    ],
  },
};
