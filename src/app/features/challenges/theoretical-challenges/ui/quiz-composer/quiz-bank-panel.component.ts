import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GradeScale } from '../../data-access/grade-scale';
import { TheoryItemSummary } from '../../data-access/theory-bank.models';
import { StatementTextPipe } from '../statement-view/statement-view.component';
import { TheoryQuestionViewComponent } from '../theory-question-view/theory-question-view.component';
import { QuizBankRow, QuizRecentRow } from './quiz-composer.models';

/**
 * The professor's bank, always next to the quiz: search as you type, filter by type, look at a
 * question without leaving the list, and add one or several at once. Presentational: the page
 * fetches the bank and owns the selection.
 */
@Component({
  selector: 'app-quiz-bank-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    StatementTextPipe,
    TheoryQuestionViewComponent,
    TPipe,
  ],
  templateUrl: './quiz-bank-panel.component.html',
  styleUrl: './quiz-bank-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizBankPanelComponent {
  readonly rows = input.required<readonly QuizBankRow[]>();
  readonly searchInput = input('');
  readonly typeOptions = input.required<GenericSelectOption[]>();
  readonly typeValue = input.required<string>();
  readonly loading = input(false);
  /** True while a refetch replaces a list that is already on screen. */
  readonly refreshing = input(false);
  readonly failed = input(false);
  /** The bank has no question at all. */
  readonly empty = input(false);
  readonly hasFilters = input(false);
  readonly page = input(0);
  readonly pageSize = input.required<number>();
  readonly total = input(0);
  readonly checkedCount = input(0);
  readonly gradeScale = input.required<GradeScale>();
  /** Whether the bank list is shown; closed, the panel lists the questions written in this session. */
  readonly bankOpen = input(false);
  readonly recentRows = input<readonly QuizRecentRow[]>([]);

  readonly bankToggle = output<void>();
  readonly editRecent = output<string>();
  readonly searchChange = output<string>();
  readonly typeChange = output<string>();
  readonly add = output<TheoryItemSummary>();
  readonly checkChange = output<{ item: TheoryItemSummary; checked: boolean }>();
  readonly addChecked = output<void>();
  readonly previewChange = output<{ item: TheoryItemSummary; open: boolean }>();
  readonly pageChange = output<number>();
  readonly retry = output<void>();
  readonly clearFilters = output<void>();
  readonly create = output<void>();
}
