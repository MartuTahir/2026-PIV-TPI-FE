import { MechanicKey } from '../arcade-walkway/mechanic-labels';
import {
  TheoryItem,
  TheoryItemBase,
  TheoryItemRequest,
  TheoryItemSummary,
  TheoryItemType,
} from '../../data-access/theory-bank.models';
import { QuizPointsEntry } from '../../data-access/quiz-points';

/** A bank question chosen for the quiz. `request` holds the professor's edit, saved as a new version. */
export interface BankSelection extends QuizPointsEntry {
  kind: 'bank';
  key: string;
  item: TheoryItemBase;
  request?: TheoryItemRequest;
}

/** A question created in this quiz; it reaches the bank when the quiz is saved. */
export interface DraftSelection extends QuizPointsEntry {
  kind: 'draft';
  key: string;
  type: TheoryItemType;
  request: TheoryItemRequest;
}

/**
 * The kinds of question the theoretical quizzes work with: the ones the composer creates and
 * filters the bank by. Numeric, calculated and true or false questions are left out.
 */
export const QUIZ_QUESTION_TYPES: readonly TheoryItemType[] = [
  'MULTIPLE_CHOICE',
  'SHORT_ANSWER',
  'OPEN_ANSWER',
  'MATCHING',
  'ORDERING',
  'MISSING_WORD',
  'CLOZE',
];

/** A question of the quiz being composed. */
export type QuizSelection = BankSelection | DraftSelection;

/**
 * How the new multiple choice questions of the quiz are graded, as the professor picks it
 * once for the whole quiz. The values are the backend `criterion.scoring.mode`; the floor
 * stays at 0, so a question never takes points away from the rest of the quiz.
 */
export type McQuizRule = 'SINGLE' | 'ALL_OR_NOTHING' | 'PARTIAL_WRONG_CANCELS';

export const MC_QUIZ_RULES: readonly McQuizRule[] = [
  'SINGLE',
  'PARTIAL_WRONG_CANCELS',
  'ALL_OR_NOTHING',
];

/** One question of the bank panel, ready to render. */
export interface QuizBankRow {
  summary: TheoryItemSummary;
  typeLabel: string;
  added: boolean;
  checked: boolean;
  previewOpen: boolean;
  previewLoading: boolean;
  previewError: boolean;
  preview: TheoryItem | null;
}

/** One question of the quiz list, ready to render. */
export interface QuizQuestionRow {
  key: string;
  position: number;
  statement: string;
  typeLabel: string;
  pointsInput: string;
  pointsError: string;
  locked: boolean;
  /** Created or edited here: saving it writes to the bank. */
  pendingBankWrite: boolean;
  mechanic: MechanicKey | null;
}
