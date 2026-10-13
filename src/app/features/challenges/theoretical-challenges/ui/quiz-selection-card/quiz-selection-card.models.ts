import { TheoryItemBase, TheoryItemType } from '../../data-access/theory-bank.models';

/** A bank question selected for the composition. */
export interface BankSelection {
  kind: 'bank';
  key: string;
  item: TheoryItemBase;
  pointsInput: string;
}

/** A new draft selected for the composition. */
export interface DraftSelection {
  kind: 'draft';
  key: string;
  type: TheoryItemType;
  pointsInput: string;
}

/** A question selected for the composition. */
export type QuizSelection = BankSelection | DraftSelection;
