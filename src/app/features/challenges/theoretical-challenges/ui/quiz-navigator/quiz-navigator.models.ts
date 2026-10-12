import { TheoryItemType } from '../../data-access/theory-bank.models';

export interface QuizNavigatorItem {
  index: number;
  key: string;
  statement: string;
  type: TheoryItemType;
  typeLabel: string;
  kind: 'draft' | 'bank';
  isComplete: boolean;
  points: string;
  hasPointsError: boolean;
}
