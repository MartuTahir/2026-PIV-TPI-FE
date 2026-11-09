import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept on the challenge catalog, creation/edition form, my attempts, and shared
 * catalog screens. The texts live in the `challenges.help.*` dictionaries. The evidence behind each
 * text is in `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
 */
export const CHALLENGES_HELP_TOPICS: Readonly<
  Record<
    | 'catalog'
    | 'challengeForm'
    | 'challengeTitle'
    | 'advancedSettings'
    | 'myAttempts'
    | 'marketplace'
    | 'marketplacePreviewQuestions'
    | 'studentAttempts',
    HelpTopic
  >
> = {
  catalog: {
    id: 'catalog',
    titleKey: 'challenges.help.catalog.title',
    stepKeys: [
      'challenges.help.catalog.step1',
      'challenges.help.catalog.step2',
      'challenges.help.catalog.step3',
    ],
    staffKey: 'challenges.help.catalog.staff',
  },
  challengeForm: {
    id: 'challengeForm',
    titleKey: 'challenges.help.challengeForm.title',
    stepKeys: [
      'challenges.help.challengeForm.step1',
      'challenges.help.challengeForm.step2',
      'challenges.help.challengeForm.step3',
    ],
    staffKey: 'challenges.help.challengeForm.staff',
  },
  challengeTitle: {
    id: 'challengeTitle',
    titleKey: 'challenges.help.challengeTitle.title',
    stepKeys: [
      'challenges.help.challengeTitle.step1',
      'challenges.help.challengeTitle.step2',
      'challenges.help.challengeTitle.step3',
    ],
    staffKey: 'challenges.help.challengeTitle.staff',
  },
  advancedSettings: {
    id: 'advancedSettings',
    titleKey: 'challenges.help.advancedSettings.title',
    stepKeys: [
      'challenges.help.advancedSettings.step1',
      'challenges.help.advancedSettings.step2',
      'challenges.help.advancedSettings.step3',
    ],
    staffKey: 'challenges.help.advancedSettings.staff',
  },
  myAttempts: {
    id: 'myAttempts',
    titleKey: 'challenges.help.myAttempts.title',
    stepKeys: [
      'challenges.help.myAttempts.step1',
      'challenges.help.myAttempts.step2',
      'challenges.help.myAttempts.step3',
    ],
  },
  marketplace: {
    id: 'marketplace',
    titleKey: 'challenges.help.marketplace.title',
    stepKeys: [
      'challenges.help.marketplace.step1',
      'challenges.help.marketplace.step2',
      'challenges.help.marketplace.step3',
    ],
    staffKey: 'challenges.help.marketplace.staff',
  },
  marketplacePreviewQuestions: {
    id: 'marketplacePreviewQuestions',
    titleKey: 'challenges.help.marketplacePreviewQuestions.title',
    stepKeys: [
      'challenges.help.marketplacePreviewQuestions.step1',
      'challenges.help.marketplacePreviewQuestions.step2',
      'challenges.help.marketplacePreviewQuestions.step3',
    ],
    staffKey: 'challenges.help.marketplacePreviewQuestions.staff',
  },
  studentAttempts: {
    id: 'studentAttempts',
    titleKey: 'challenges.help.studentAttempts.title',
    stepKeys: [
      'challenges.help.studentAttempts.step1',
      'challenges.help.studentAttempts.step2',
      'challenges.help.studentAttempts.step3',
    ],
    staffKey: 'challenges.help.studentAttempts.staff',
  },
};
