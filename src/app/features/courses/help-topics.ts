import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the Courses screens: the access restrictions of a section and the
 * result of a roster CSV import. The texts live in the `courses.help.*` dictionaries. The evidence
 * behind each text is in `help-sources.ts`, which only the spec reads, so it does not travel in the
 * bundle.
 */
export const COURSES_HELP_TOPICS: Readonly<
  Record<'restrictions' | 'conditions' | 'importMetrics' | 'skippedRows', HelpTopic>
> = {
  restrictions: {
    id: 'restrictions',
    titleKey: 'courses.help.restrictions.title',
    stepKeys: [
      'courses.help.restrictions.step1',
      'courses.help.restrictions.step2',
      'courses.help.restrictions.step3',
    ],
  },
  conditions: {
    id: 'conditions',
    titleKey: 'courses.help.conditions.title',
    stepKeys: [
      'courses.help.conditions.step1',
      'courses.help.conditions.step2',
      'courses.help.conditions.step3',
    ],
  },
  importMetrics: {
    id: 'importMetrics',
    titleKey: 'courses.help.importMetrics.title',
    stepKeys: ['courses.help.importMetrics.step1', 'courses.help.importMetrics.step2'],
  },
  skippedRows: {
    id: 'skippedRows',
    titleKey: 'courses.help.skippedRows.title',
    stepKeys: [
      'courses.help.skippedRows.step1',
      'courses.help.skippedRows.step2',
      'courses.help.skippedRows.step3',
    ],
  },
};
