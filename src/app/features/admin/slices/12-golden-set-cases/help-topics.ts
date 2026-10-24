import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the institutional golden set screen, beside the page heading: what the golden set is,
 * what its cases carry and what happens when a version is published. The texts live in the
 * `admin.goldenSetCases.help.institutionalGoldenSet.*` dictionaries. The evidence behind the text
 * is in `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
 */
export const GOLDEN_SET_CASES_HELP_TOPICS: Readonly<Record<'institutionalGoldenSet', HelpTopic>> = {
  institutionalGoldenSet: {
    id: 'institutionalGoldenSet',
    titleKey: 'admin.goldenSetCases.help.institutionalGoldenSet.title',
    stepKeys: [
      'admin.goldenSetCases.help.institutionalGoldenSet.step1',
      'admin.goldenSetCases.help.institutionalGoldenSet.step2',
      'admin.goldenSetCases.help.institutionalGoldenSet.step3',
    ],
  },
};
