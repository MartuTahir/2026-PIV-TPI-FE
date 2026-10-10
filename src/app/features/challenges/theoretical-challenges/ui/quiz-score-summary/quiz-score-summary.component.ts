import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericProgress,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/**
 * Score footer of the quiz composition: points total against the full score, the even-split
 * and save actions, and the reason saving is blocked. Presentational: the container owns the
 * numbers and the mutations.
 */
@Component({
  selector: 'app-quiz-score-summary',
  imports: [GenericButton, GenericCallout, GenericProgress, TPipe],
  templateUrl: './quiz-score-summary.component.html',
  styleUrl: './quiz-score-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizScoreSummaryComponent {
  /** Options for the grade scale select. */
  readonly gradeScaleOptions = input<GenericSelectOption[]>([]);

  /** Selected grade scale value as string. */
  readonly gradeScaleValue = input<string>('100');

  /** Emitted when the user changes the scale. */
  readonly scaleChange = output<string>();

  /** Points added so far, formatted for display. */
  readonly totalLabel = input.required<string>();

  /** Full score of the grade scale, formatted for display. */
  readonly fullScoreLabel = input.required<string>();

  /** Points added so far, in cents, for the progress bar. */
  readonly total = input.required<number>();

  /** Full score in cents, the progress bar maximum. */
  readonly fullScore = input.required<number>();

  readonly tone = input.required<'success' | 'danger' | 'secondary'>();

  /** Whether there is any question to split the points between. */
  readonly canDistribute = input(false);

  readonly canSave = input(false);

  readonly submitting = input(false);

  /** Why saving is blocked; `null` once the quiz is ready to save. */
  readonly disabledReason = input<string | null>(null);

  readonly submitError = input<string | null>(null);

  readonly distribute = output<void>();

  readonly save = output<void>();
}
