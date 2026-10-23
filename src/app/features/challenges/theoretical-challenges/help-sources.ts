import type { HelpSources } from '../../../core/ui/help-hint/help-hint.models';
import type { THEORY_HELP_TOPICS, TypeWithHelp } from './help-topics';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Guzmán Facundo (G04), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic and each entry for at
 * least one source: a help without evidence does not compile.
 */
export const THEORY_HELP_SOURCES: Readonly<Record<keyof typeof THEORY_HELP_TOPICS, HelpSources>> = {
  // Twenty is the most categories one question can be in (HU110); past it the backend answers 422.
  categories: [
    '2026-PIV-TPI-FE@c76330797:src/app/features/challenges/theoretical-challenges/data-access/item-category.models.ts (L4-L5)',
    OWNER,
  ],
};

/** Where the text of each question type comes from: what its editor already tells the professor. */
const FORM = '2026-PIV-TPI-FE@c76330797:src/assets/i18n/es.json';
const EDITOR =
  '2026-PIV-TPI-FE@c76330797:src/app/features/challenges/theoretical-challenges/ui/theory-item-form';

/** Evidence behind the help of each question type. */
export const THEORY_TYPE_HELP_SOURCES: Readonly<Record<TypeWithHelp, HelpSources>> = {
  MULTIPLE_CHOICE: [`${EDITOR}/theory-choice-editor.component.html`, OWNER],
  TRUE_FALSE: [`${EDITOR}/theory-item-form.component.html (TRUE_FALSE)`, OWNER],
  MATCHING: [`${EDITOR}/theory-matching-editor.component.html`, OWNER],
  ORDERING: [`${FORM} (theoryForm.orderingHelp)`, OWNER],
  SHORT_ANSWER: [`${FORM} (theoryForm.acceptedAny)`, OWNER],
  NUMERIC: [`${FORM} (theoryForm.numericHelp)`, OWNER],
  MISSING_WORD: [`${FORM} (theoryForm.mwHelp)`, OWNER],
  OPEN_ANSWER: [`${FORM} (theoryForm.openHelp)`, OWNER],
  CLOZE: [`${FORM} (theoryForm.clozeHelp)`, OWNER],
  CALCULATED: [`${FORM} (theoryForm.variablesHelp)`, OWNER],
  CALCULATED_MULTIPLE_CHOICE: [`${FORM} (theoryForm.distractorsHelp)`, OWNER],
};
