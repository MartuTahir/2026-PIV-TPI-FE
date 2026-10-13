import { TheoryItem, TheoryItemSummary } from '../../data-access/theory-bank.models';

export interface QuizBankDrawerItem {
  readonly summary: TheoryItemSummary;
  readonly typeLabel: string;
  readonly modalityLabel: string;
  readonly added: boolean;
  readonly previewOpen: boolean;
  readonly previewLoading: boolean;
  readonly previewError: boolean;
  readonly preview: TheoryItem | null;
}
