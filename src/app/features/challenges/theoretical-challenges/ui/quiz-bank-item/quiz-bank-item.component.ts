import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { StatementTextPipe } from '../statement-view/statement-view.component';

/**
 * One question of the bank picker: statement, type, add action and a collapsible preview.
 * Presentational: the preview body is projected, so the container decides what to load.
 */
@Component({
  selector: 'li[app-quiz-bank-item]',
  imports: [GenericBadge, GenericButton, GenericDisclosure, TPipe, StatementTextPipe],
  templateUrl: './quiz-bank-item.component.html',
  styleUrl: './quiz-bank-item.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizBankItemComponent {
  readonly statement = input.required<string>();

  readonly typeLabel = input.required<string>();

  readonly modalityLabel = input.required<string>();

  /** Whether the question is already part of the quiz. */
  readonly added = input(false);

  readonly previewOpen = input(false);

  readonly add = output<void>();

  readonly previewChange = output<boolean>();
}
