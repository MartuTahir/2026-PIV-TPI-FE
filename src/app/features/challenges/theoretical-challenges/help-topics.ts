import type { HelpTopic } from '../../../core/ui/help-hint/help-hint.models';
import type { TheoryItemType } from './data-access/theory-bank.models';

/** The question types with a help: «Calculada simple» has none until its text is approved. */
export const TYPES_WITH_HELP = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'MATCHING',
  'ORDERING',
  'SHORT_ANSWER',
  'NUMERIC',
  'MISSING_WORD',
  'OPEN_ANSWER',
  'CLOZE',
  'CALCULATED',
  'CALCULATED_MULTIPLE_CHOICE',
] as const satisfies readonly TheoryItemType[];

/** A question type with a help. */
export type TypeWithHelp = (typeof TYPES_WITH_HELP)[number];

/** The help of a question type: its name, as the type select shows it, and what it is. */
const typeTopic = (type: TypeWithHelp): HelpTopic => ({
  id: `type-${type}`,
  titleKey: `theoryBank.type.${type}`,
  stepKeys: [`theoryBankUi.help.types.${type}.step1`],
});

/** The help of each question type, beside the type select of the editor. */
export const THEORY_TYPE_HELP_TOPICS = Object.fromEntries(
  TYPES_WITH_HELP.map(type => [type, typeTopic(type)]),
) as Readonly<Record<TypeWithHelp, HelpTopic>>;

/**
 * Help of each concept of the theoretical challenges screens. The texts live in the
 * `theoryBankUi.help.*` dictionaries. The evidence behind each text is in `help-sources.ts`, which
 * only the spec reads, so it does not travel in the bundle.
 */
export const THEORY_HELP_TOPICS: Readonly<
  Record<
    'categories' | 'draftVersion' | 'draftImport' | 'correctionQueue' | 'integrityQueue',
    HelpTopic
  >
> = {
  correctionQueue: {
    id: 'correctionQueue',
    titleKey: 'manualCorrection.help.title',
    stepKeys: ['manualCorrection.help.step1', 'manualCorrection.help.step2'],
  },
  integrityQueue: {
    id: 'integrityQueue',
    titleKey: 'integrity.help.title',
    stepKeys: ['integrity.help.step1'],
  },
  categories: {
    id: 'categories',
    titleKey: 'theoryBankUi.help.categories.title',
    stepKeys: [
      'theoryBankUi.help.categories.step1',
      'theoryBankUi.help.categories.step2',
      'theoryBankUi.help.categories.step3',
    ],
  },
  draftVersion: {
    id: 'draftVersion',
    titleKey: 'theoryBankUi.help.draftVersion.title',
    stepKeys: [
      'theoryBankUi.help.draftVersion.step1',
      'theoryBankUi.help.draftVersion.step2',
      'theoryBankUi.help.draftVersion.step3',
    ],
  },
  draftImport: {
    id: 'draftImport',
    titleKey: 'theoryBankUi.help.draftImport.title',
    stepKeys: ['theoryBankUi.help.draftImport.step1', 'theoryBankUi.help.draftImport.step2'],
  },
};
