import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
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
import { QuizBankRow } from './quiz-composer.models';
import { AnnouncePaginationDirective } from '../../../../../core/a11y/pagination-announcer.directive';

/**
 * The professor's bank, inside the side drawer of the composer: search as you type, filter by
 * type, look at a question without leaving the list, and add one or several at once.
 * Presentational: the page fetches the bank and owns the selection.
 */
@Component({
  selector: 'app-quiz-bank-panel',
  imports: [
    AnnouncePaginationDirective,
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
  /** HU110: every question, the ones without a category, and each category of the professor. */
  readonly categoryOptions = input.required<GenericSelectOption[]>();
  readonly categoryValue = input.required<string>();
  /** HU110: a category filter is applied, so its questions can be added all at once. */
  readonly canAddAll = input(false);
  /** True while every question of the filter is being fetched. */
  readonly addingAll = input(false);
  /** The last "add all" could not fetch the questions. */
  readonly addAllFailed = input(false);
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

  readonly searchChange = output<string>();
  readonly typeChange = output<string>();
  readonly categoryChange = output<string>();
  /** HU110: adds the questions of the active filter that are not in the quiz yet. */
  readonly addAll = output<void>();
  readonly add = output<TheoryItemSummary>();
  readonly checkChange = output<{ item: TheoryItemSummary; checked: boolean }>();
  readonly addChecked = output<void>();
  readonly previewChange = output<{ item: TheoryItemSummary; open: boolean }>();
  readonly pageChange = output<number>();
  readonly retry = output<void>();
  readonly clearFilters = output<void>();
  readonly create = output<void>();
  /** Closes the bank and goes back to the quiz. */
  readonly back = output<void>();
}
