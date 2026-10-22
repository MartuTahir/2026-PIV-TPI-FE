import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/**
 * The footer of the composer's question step: the score of the quiz with "Repartir parejo", how
 * the student moves through the quiz, whether the questions come in a random order, and "Revisar
 * y guardar". Presentational: the page owns the points, the settings and the steps.
 */
@Component({
  selector: 'app-quiz-score-footer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericProgress,
    GenericSelect,
    GenericSwitch,
    GenericTooltip,
    TPipe,
  ],
  templateUrl: './quiz-score-footer.component.html',
  styleUrl: './quiz-score-footer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizScoreFooterComponent {
  /** The sum of the points, in cents of the scale. */
  readonly totalCents = input.required<number>();
  /** The full score, in cents of the scale. */
  readonly fullScore = input.required<number>();
  readonly totalLabel = input.required<string>();
  readonly fullScoreLabel = input.required<string>();
  readonly tone = input<'success' | 'danger' | 'gold'>('gold');
  /** Whether the quiz has questions to split the score among. */
  readonly canSplit = input(false);
  readonly navigationOptions = input.required<GenericSelectOption[]>();
  readonly navigation = input.required<string>();
  readonly navigationHint = input('');
  /** Whether each attempt draws its own question order (HU100). */
  readonly randomOrder = input(false);
  readonly randomOrderHint = input('');
  readonly canSave = input(false);
  /** Why the quiz cannot be saved yet; null when it can. */
  readonly blockedReason = input<string | null>(null);
  /** The question the reason talks about, to jump to it; null when it is about the whole quiz. */
  readonly blockedPosition = input<number | null>(null);
  readonly submitError = input<string | null>(null);

  readonly split = output<void>();
  readonly navigationChange = output<string>();
  readonly randomOrderChange = output<boolean>();
  /** "Revisar y guardar": on to the review. */
  readonly review = output<void>();
  /** Takes the professor to the question that blocks the save. */
  readonly jump = output<number>();
}
