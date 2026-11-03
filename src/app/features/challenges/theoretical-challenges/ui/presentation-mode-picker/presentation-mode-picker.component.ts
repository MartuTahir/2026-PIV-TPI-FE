import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { PresentationMode } from '../../data-access/content-catalog.models';
import { DEFAULT_WORLD, RoadmapWorld } from '../../data-access/roadmap-world';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { StudentPet } from '../../data-access/student-pet';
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
 * "Modo de juego" (HU97 CA1, CA2): the student chooses how to see the quiz when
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
      <div class="mode-options">
        @for (option of options; track option.mode) {
          <label
            class="mode-option"
            [class.selected]="isSelected(option)"
            [class.blocked]="isBlocked(option)"
          >
            <input
              type="radio"
              name="presentation-mode"
              [value]="option.mode"
              [checked]="isSelected(option)"
              [disabled]="isBlocked(option)"
              [attr.cdkFocusInitial]="isSelected(option) ? '' : null"
              (change)="value.set(option.mode)"
            />
            <div class="mini-screen" aria-hidden="true" inert>
              @if (option.mode === 'ARCADE') {
                <app-arcade-walkway
                  [questions]="sampleQuestions"
                  [world]="world()"
                  [pet]="pet()"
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
            @if (isBlocked(option)) {
              <span class="mode-description mode-blocked">{{ blockedReason() }}</span>
            } @else {
              <span class="mode-description">{{ option.descriptionKey | t }}</span>
            }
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

      .mode-options {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
        gap: 1.5rem;
      }

      .mode-option {
        position: relative;
        display: grid;
        gap: 0.6rem;
        padding: 1rem;
        border: 2px solid var(--tpi-border);
        border-radius: 0.5rem;
        background: var(--tpi-surface);
        cursor: pointer;
      }

      .mode-option.selected {
        border-color: var(--tpi-primary);
        box-shadow: 0 0 0 2px var(--tpi-primary);
      }

      /* A view the quiz cannot use: still shown, so the student sees why it is not offered. */
      .mode-option.blocked {
        cursor: not-allowed;
        opacity: 0.7;
      }

      .mode-blocked {
        color: var(--tpi-text);
      }

      .mode-option:has(input:focus-visible) {
        outline: 3px solid var(--tpi-primary);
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
        background: var(--tpi-bg);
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
        background: var(--tpi-surface);
        border: 1px solid var(--tpi-border);
        border-radius: 0.375rem;
      }

      .sample-question p {
        margin: 0;
        font-size: 1.1rem;
      }

      .sample-choice {
        padding: 0.35rem 0.6rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.375rem;
        font-size: 1rem;
      }

      .mode-label {
        font-size: 1.35rem;
        font-weight: 600;
      }

      .mode-description {
        font-size: 1rem;
        color: var(--tpi-text-secondary);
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

  /** The same student pet that plays the attempt, including its chosen color. */
  readonly pet = input<StudentPet | null>(null);

  /**
   * Why the arcade cannot be chosen for this quiz (the caller knows a reason), or
   * null when it can. The arcade card then stays visible, disabled, with this reason.
   */
  readonly blockedReason = input<string | null>(null);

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
   * Whether a card cannot be chosen: the arcade, when the quiz has a reason it cannot be played.
   * @param option the card
   * @returns true for the blocked arcade card
   */
  isBlocked(option: ModeOption): boolean {
    return option.mode === 'ARCADE' && this.blockedReason() !== null;
  }
}
