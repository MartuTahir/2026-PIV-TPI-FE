import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GameModeCard } from './quiz-composer.models';

/** Arrow keys that move the choice, with the direction they move it in. */
const ARROW_STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Step 1 of the composer: the game mode, as large cards with art. The kit's option cards take no
 * image, so each card is a kit-styled button acting as a radio: the arrows move the choice and only
 * the chosen card takes the Tab stop, as a native radio group does. Presentational: the page owns
 * the mode and the step.
 */
@Component({
  selector: 'app-quiz-mode-step',
  imports: [GenericButton, GenericButtonStyle, TPipe],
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

  private readonly enabledCards = computed(() => this.cards().filter(card => !card.disabled));

  /** The card that takes the Tab stop: the chosen one, or the first enabled when none is. */
  protected readonly focusableValue = computed(() => {
    const enabled = this.enabledCards();
    return (enabled.find(card => card.value === this.value()) ?? enabled[0])?.value;
  });

  /** Moves the choice to the next or previous enabled card, wrapping around, and focuses it. */
  protected moveWithArrows(event: KeyboardEvent): void {
    const step = ARROW_STEP[event.key];
    const enabled = this.enabledCards();
    if (!step || enabled.length === 0) return;
    event.preventDefault();
    const current = enabled.findIndex(card => card.value === this.value());
    const next = enabled[(current + step + enabled.length) % enabled.length];
    this.valueChange.emit(next.value);
    const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
    group?.querySelector<HTMLButtonElement>(`[data-mode="${next.value}"]`)?.focus();
  }
}
