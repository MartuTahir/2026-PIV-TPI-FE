import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { PresentationMode } from '../../data-access/content-catalog.models';
import { DEFAULT_WORLD, RoadmapWorld } from '../../data-access/roadmap-world';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { TPipe } from '../../../../../core/i18n';
import { ArcadeWalkwayComponent } from '../arcade-walkway/arcade-walkway.component';

/** One choice of the picker, with what it promises to the student. */
interface ModeOption {
  mode: PresentationMode;
  labelKey: string;
  descriptionKey: string;
}

/**
 * Three placeholder characters for the arcade preview. True or false, so the
 * preview shows the doors the walkway puts after them, as the student sees them.
 */
const SAMPLE_QUESTIONS: StudentQuestion[] = [1, 2, 3].map(itemVersionId => ({
  itemVersionId,
  statement: '',
  type: 'TRUE_FALSE',
  points: 0,
  payload: {},
}));

/** One card per mode; the scene is not chosen here, it comes from the challenge's world. */
const MODE_OPTIONS: readonly ModeOption[] = [
  {
    mode: 'CLASSIC',
    labelKey: 'presentationMode.classicLabel',
    descriptionKey: 'presentationMode.classicDescription',
  },
  {
    mode: 'ARCADE',
    labelKey: 'presentationMode.arcadeLabel',
    descriptionKey: 'presentationMode.arcadeDescription',
  },
];

/**
 * "Modo de juego" (HU74 CA1, CA2): the student chooses how to see the quiz when
 * the attempt opens, with a small preview of each mode. The scene of the arcade modes
 * is not chosen: it is the one of the roadmap world the challenge is in.
 *
 * The previews are built with the real walkway, at half size and inert, so
 * they never drift from what the student gets. They are hidden from screen
 * readers: the label and the description already say what each mode is.
 */
@Component({
  selector: 'app-presentation-mode-picker',
  imports: [ArcadeWalkwayComponent, TPipe],
  template: `
    <fieldset class="mode-picker">
      <!-- The step already shows the name; the legend only names the group for screen readers. -->
      <legend class="visually-hidden">{{ 'presentationMode.legend' | t }}</legend>
      @if (savedMode() === 'CLASSIC') {
        <p class="hint">{{ 'presentationMode.classicLocked' | t }}</p>
      }
      <div class="mode-options">
        @for (option of options; track option.mode) {
          <label
            class="mode-option"
            [class.selected]="isSelected(option)"
            [class.disabled]="!isAllowed(option)"
          >
            <input
              type="radio"
              name="presentation-mode"
              [value]="option.mode"
              [checked]="isSelected(option)"
              [disabled]="!isAllowed(option)"
              (change)="choose(option)"
            />
            <div class="mini-screen" aria-hidden="true" inert>
              @if (option.mode === 'ARCADE') {
                <app-arcade-walkway
                  [questions]="sampleQuestions"
                  [world]="world()"
                  [interactive]="false"
                />
              } @else {
                <div class="classic-sample">
                  @for (n of [1, 2, 3]; track n) {
                    <div class="sample-question">
                      <p>{{ 'presentationMode.sampleQuestion' | t: { n } }}</p>
                      <span class="sample-choice">TCP</span>
                      <span class="sample-choice">UDP</span>
                    </div>
                  }
                </div>
              }
            </div>
            <span class="mode-label">{{ option.labelKey | t }}</span>
            <span class="mode-description">{{ option.descriptionKey | t }}</span>
          </label>
        }
      </div>
    </fieldset>
  `,
  styles: [
    `
      .mode-picker {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        border: 0;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .hint {
        margin: 0;
        font-size: 0.85rem;
        color: var(--color-ink-soft, #3a342c);
      }

      .mode-options {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
        gap: 1.5rem;
      }

      .mode-option {
        position: relative;
        display: grid;
        gap: 0.6rem;
        padding: 1rem;
        border: 2px solid var(--color-line, #c4b396);
        border-radius: 0.5rem;
        background: var(--color-surface, #f7f1e4);
        cursor: pointer;
      }

      .mode-option.selected {
        border-color: var(--color-brand, #0c2e32);
        box-shadow: 0 0 0 2px var(--color-brand, #0c2e32);
      }

      .mode-option.disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }

      .mode-option:has(input:focus-visible) {
        outline: 3px solid var(--color-gold, #c4921a);
        outline-offset: 2px;
      }

      /* The radio stays in the accessibility tree; the whole card is its label. */
      .mode-option input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }

      /* 16:9 like the real screen: the preview grows with the card. */
      .mini-screen {
        aspect-ratio: 16 / 9;
        overflow: hidden;
        border-radius: 0.25rem;
        background: var(--color-surface-2, #eadfc8);
      }

      /* The real frame at half its size: a picture of the student's screen. */
      .mini-screen > * {
        width: 200%;
        transform: scale(0.5);
        transform-origin: top left;
        pointer-events: none;
      }

      .classic-sample {
        display: grid;
        gap: 0.5rem;
        padding: 0.75rem;
      }

      .sample-question {
        display: grid;
        gap: 0.4rem;
        padding: 0.6rem;
        background: var(--color-surface, #f7f1e4);
        border: 1px solid var(--color-line, #c4b396);
        border-radius: 0.375rem;
      }

      .sample-question p {
        margin: 0;
        font-size: 1.1rem;
      }

      .sample-choice {
        padding: 0.35rem 0.6rem;
        border: 1px solid var(--color-line, #c4b396);
        border-radius: 0.375rem;
        font-size: 1rem;
      }

      .mode-label {
        font-size: 1.35rem;
        font-weight: 600;
      }

      .mode-description {
        font-size: 1rem;
        color: var(--color-ink-soft, #3a342c);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresentationModePickerComponent {
  /** The chosen mode, two-way bound with the page. */
  readonly value = model<PresentationMode>('CLASSIC');

  /** The roadmap world of the challenge: the arcade preview is drawn with its scene. */
  readonly world = input<RoadmapWorld>(DEFAULT_WORLD);

  /**
   * The mode the quiz was already saved with, when it exists. A classic quiz never becomes an
   * arcade one (decision of 11/10); an arcade quiz can still be played in the classic mode.
   * Null for a new quiz, which can pick any mode.
   */
  readonly savedMode = input<PresentationMode | null>(null);

  readonly options = MODE_OPTIONS;

  readonly sampleQuestions = SAMPLE_QUESTIONS;

  /**
   * Whether a card is the current choice.
   * @param option the card
   * @returns true for the chosen mode
   */
  isSelected(option: ModeOption): boolean {
    return option.mode === this.value();
  }

  /**
   * Whether a card can be chosen: everything for a new quiz, but never the arcade for a quiz
   * saved as classic.
   * @param option the card
   * @returns false for the arcade card of a classic quiz
   */
  isAllowed(option: ModeOption): boolean {
    return !(this.savedMode() === 'CLASSIC' && option.mode === 'ARCADE');
  }

  /**
   * Chooses a card's mode, unless the quiz's saved mode forbids it.
   * @param option the card
   */
  choose(option: ModeOption): void {
    if (this.isAllowed(option)) {
      this.value.set(option.mode);
    }
  }
}
