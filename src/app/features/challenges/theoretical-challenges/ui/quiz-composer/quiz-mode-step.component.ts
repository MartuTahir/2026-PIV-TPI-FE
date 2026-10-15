import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GameModeCard } from './quiz-composer.models';

/**
 * Step 1 of the composer: the game mode, as large cards with art. The kit's option cards take no
 * image, so they are native radios. Presentational: the page owns the mode and the step.
 */
@Component({
  selector: 'app-quiz-mode-step',
  imports: [GenericButton, TPipe],
  templateUrl: './quiz-mode-step.component.html',
  styleUrl: './quiz-mode-step.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizModeStepComponent {
  readonly cards = input.required<readonly GameModeCard[]>();
  /** The mode picked. */
  readonly value = input.required<string>();

  readonly valueChange = output<GameModeCard['value']>();
  /** "Continuar": on to the questions. */
  readonly continued = output<void>();
}
