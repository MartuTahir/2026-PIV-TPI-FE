import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericProgress,
  GenericSegmented,
  GenericSelectOption,
  GenericSwitch,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { THEORY_HELP_TOPICS } from '../../help-topics';

export type ScoreTone = 'success' | 'danger' | 'gold';

/**
 * Colour of the score bar for a total against the full score, both in cents. A total within the
 * tolerance the composer accepts for rounding (99,99 of 100) is green too; the save normalizes
 * that shortfall to an exact total.
 */
export function scoreTone(
  totalCents: number,
  fullScoreCents: number,
  withinTolerance = false,
): ScoreTone {
  if (withinTolerance || totalCents === fullScoreCents) return 'success';
  if (totalCents > fullScoreCents || totalCents * 2 < fullScoreCents) return 'danger';
  return 'gold';
}

/**
 * The footer of the composer's question step: one row, in this order: how the student moves
 * through the quiz, whether each student gets only some of the questions, whether they come in a
 * random order, the score bar, "Repartir equitativamente"
 * and "Revisar y guardar". Presentational: the page owns the points, the settings and the steps.
 */
@Component({
  selector: 'app-quiz-score-footer',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericProgress,
    GenericSegmented,
    GenericSwitch,
    GenericTooltip,
    TPipe,
    HelpHintComponent,
  ],
  templateUrl: './quiz-score-footer.component.html',
  styleUrl: './quiz-score-footer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizScoreFooterComponent {
  protected readonly helpTopics = THEORY_HELP_TOPICS;
  /** The sum of the points, in cents of the scale. */
  readonly totalCents = input.required<number>();
  /** The full score, in cents of the scale. */
  readonly fullScore = input.required<number>();
  /** Whether the total is within the tolerance of the full score: the bar is green then. */
  readonly withinTolerance = input(false);
  readonly totalLabel = input.required<string>();
  readonly fullScoreLabel = input.required<string>();
  /** Whether the quiz has questions to split the score among. */
  readonly canSplit = input(false);
  readonly navigationOptions = input.required<GenericSelectOption[]>();
  readonly navigation = input.required<string>();
  /** Whether each attempt draws its own question order (HU100). */
  readonly randomOrder = input(false);
  readonly randomOrderHint = input('');
  /** Whether the student sees the correction when finished (on by default). */
  readonly showCorrection = input(true);
  /**
   * Question pool: each student gets some of the questions, in their own order. The order switch and
   * the even split have nothing left to do, so they go away.
   */
  readonly drawMode = input(false);
  /** Whether the quiz can draw at all: a wizard quiz never does, so it has no switch. */
  readonly drawAvailable = input(true);
  /** The switch shows but does not move: the quiz mixes fixed and drawn questions. */
  readonly drawDisabled = input(false);
  /** What the draw does, or why it cannot be turned on, in the "?" beside the switch. */
  readonly drawHelp = input('');
  readonly drawModeChange = output<boolean>();
  readonly canSave = input(false);
  /** Why the quiz cannot be saved yet; null when it can. */
  readonly blockedReason = input<string | null>(null);
  /** The question the reason talks about, to jump to it; null when it is about the whole quiz. */
  readonly blockedPosition = input<number | null>(null);
  readonly submitError = input<string | null>(null);
  /** Leaves out «Revisar y guardar»: a page that embeds the composer reviews and saves it itself. */
  readonly reviewHidden = input(false);

  /**
   * The bar's colour follows how much of the full score is given out: under half it is red, up to
   * the full score it is gold, exactly the full score it is green, and over it red again.
   */
  readonly tone = computed<ScoreTone>(() =>
    scoreTone(this.totalCents(), this.fullScore(), this.withinTolerance()),
  );

  readonly split = output<void>();
  readonly navigationChange = output<string>();
  readonly randomOrderChange = output<boolean>();
  readonly showCorrectionChange = output<boolean>();
  /** "Revisar y guardar": on to the review. */
  readonly review = output<void>();
  /** Takes the professor to the question that blocks the save. */
  readonly jump = output<number>();
  /** Leaves the composer; the leave guard confirms first when the composition has unsaved work. */
  readonly exit = output<void>();
  /** Leaves out «Salir»: the page that embeds the composer owns the way out. */
  readonly exitHidden = input(false);

  /** The switch, to name its native input by the random order hint once it is rendered (HU100). */
  private readonly randomOrderSwitch = viewChild('randomOrderSwitch', {
    read: ElementRef,
  });

  constructor() {
    afterNextRender(() => {
      const host = this.randomOrderSwitch()?.nativeElement as HTMLElement | undefined;
      host?.querySelector('input')?.setAttribute('aria-describedby', 'random-order-hint');
    });
  }
}
