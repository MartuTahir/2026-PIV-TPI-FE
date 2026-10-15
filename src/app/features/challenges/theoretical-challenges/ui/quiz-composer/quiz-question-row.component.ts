import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon, GenericInput } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { QuizQuestionRow } from './quiz-composer.models';

/**
 * One question of the quiz being composed, in a single line: position, statement, type, its
 * points (automatic or fixed by hand) and the edit and remove actions. The drag handle is
 * projected, so the page keeps owning the order.
 */
@Component({
  selector: 'li[app-quiz-question-row]',
  imports: [GenericBadge, GenericButton, GenericIcon, GenericInput, TPipe],
  templateUrl: './quiz-question-row.component.html',
  styleUrl: './quiz-question-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizQuestionRowComponent {
  readonly row = input.required<QuizQuestionRow>();

  /** The points typed by the professor: they fix the value of this question. */
  readonly pointsChange = output<string>();

  /** Switches the points between fixed by hand and filled in automatically. */
  readonly lockToggle = output<void>();

  readonly edit = output<void>();

  readonly remove = output<void>();
}
