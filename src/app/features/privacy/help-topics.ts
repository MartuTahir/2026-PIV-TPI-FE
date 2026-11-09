import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the privacy screens. The texts live in the `privacy.help.*` dictionaries;
 * where each one comes from is in `help-sources.ts`, which only the spec reads.
 */
export const PRIVACY_HELP_TOPICS: Readonly<
  Record<
    | 'deadline'
    | 'categories'
    | 'objections'
    | 'aiConsent'
    | 'elevation'
    | 'retention'
    | 'batches'
    | 'sweep',
    HelpTopic
  >
> = {
  deadline: {
    id: 'deadline',
    titleKey: 'privacy.help.deadline.title',
    stepKeys: [
      'privacy.help.deadline.step1',
      'privacy.help.deadline.step2',
      'privacy.help.deadline.step3',
    ],
  },
  categories: {
    id: 'categories',
    titleKey: 'privacy.help.categories.title',
    stepKeys: [
      'privacy.help.categories.step1',
      'privacy.help.categories.step2',
      'privacy.help.categories.step3',
    ],
  },
  objections: {
    id: 'objections',
    titleKey: 'privacy.help.objections.title',
    stepKeys: [
      'privacy.help.objections.step1',
      'privacy.help.objections.step2',
      'privacy.help.objections.step3',
    ],
  },
  aiConsent: {
    id: 'aiConsent',
    titleKey: 'privacy.help.aiConsent.title',
    stepKeys: [
      'privacy.help.aiConsent.step1',
      'privacy.help.aiConsent.step2',
      'privacy.help.aiConsent.step3',
    ],
  },
  elevation: {
    id: 'elevation',
    titleKey: 'privacy.help.elevation.title',
    stepKeys: [
      'privacy.help.elevation.step1',
      'privacy.help.elevation.step2',
      'privacy.help.elevation.step3',
    ],
  },
  retention: {
    id: 'retention',
    titleKey: 'privacy.help.retention.title',
    stepKeys: [
      'privacy.help.retention.step1',
      'privacy.help.retention.step2',
      'privacy.help.retention.step3',
    ],
  },
  batches: {
    id: 'batches',
    titleKey: 'privacy.help.batches.title',
    stepKeys: [
      'privacy.help.batches.step1',
      'privacy.help.batches.step2',
      'privacy.help.batches.step3',
    ],
  },
  sweep: {
    id: 'sweep',
    titleKey: 'privacy.help.sweep.title',
    stepKeys: ['privacy.help.sweep.step1', 'privacy.help.sweep.step2', 'privacy.help.sweep.step3'],
  },
};
