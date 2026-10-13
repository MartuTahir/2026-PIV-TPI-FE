import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TheoryItemSummary } from '../../data-access/theory-bank.models';
import { BankPagerComponent } from '../bank-pager/bank-pager.component';
import { QuizBankItemComponent } from '../quiz-bank-item/quiz-bank-item.component';
import { TheoryQuestionViewComponent } from '../theory-question-view/theory-question-view.component';

import { QuizBankDrawerItem } from './quiz-bank-drawer.models';

/** Presents the bank picker; its page keeps ownership of queries and mutations. */
@Component({
  selector: 'app-quiz-bank-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericSpinner,
    OverlayFocusDirective,
    BankPagerComponent,
    QuizBankItemComponent,
    TheoryQuestionViewComponent,
    TPipe,
  ],
  templateUrl: './quiz-bank-drawer.component.html',
  styleUrl: './quiz-bank-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizBankDrawerComponent {
  readonly open = input.required<boolean>();
  readonly searchInput = input.required<string>();
  readonly search = input.required<string>();
  readonly typeOptions = input.required<GenericSelectOption[]>();
  readonly selectedType = input.required<string>();
  readonly loading = input(false);
  readonly failed = input(false);
  readonly empty = input(false);
  readonly noResults = input(false);
  readonly hasFilters = input(false);
  readonly items = input<readonly QuizBankDrawerItem[]>([]);
  readonly page = input(0);
  readonly totalPages = input(0);

  readonly openChange = output<boolean>();
  readonly searchInputChange = output<string>();
  readonly searchSubmit = output<void>();
  readonly clearSearch = output<void>();
  readonly typeChange = output<string>();
  readonly retry = output<void>();
  readonly clearFilters = output<void>();
  readonly addItem = output<TheoryItemSummary>();
  readonly previewChange = output<{ item: TheoryItemSummary; open: boolean }>();
  readonly pageChange = output<number>();
  readonly drawerClose = output<void>();
}
