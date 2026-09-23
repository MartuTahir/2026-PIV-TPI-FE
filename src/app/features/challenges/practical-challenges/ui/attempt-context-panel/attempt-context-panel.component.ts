import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  ChallengeType,
  DIFFICULTY_LABELS,
  Difficulty,
  PRACTICAL_MODALITY_LABELS,
  PROGRAMMING_LANGUAGE_LABELS,
  ProgrammingLanguage,
} from '../../data-access/practical-challenges.models';

/**
 * Presentational panel with the statement, modality, language and the workspace
 * resources enabled for the student. It never renders correction-reserved
 * content nor the challenge repository references, because none of them is part
 * of its inputs.
 */
@Component({
  selector: 'app-attempt-context-panel',
  template: `
    <section class="context-panel">
      <h2 class="context-panel__title">Consigna</h2>
      <p class="context-panel__statement">{{ statement() }}</p>

      <dl class="context-panel__meta">
        <div class="context-panel__item">
          <dt>Modalidad</dt>
          <dd>{{ modalityLabel() }}</dd>
        </div>
        <div class="context-panel__item">
          <dt>Lenguaje</dt>
          <dd>{{ languageLabel() }}</dd>
        </div>
        @if (difficulty(); as challengeDifficulty) {
          <div class="context-panel__item">
            <dt>Dificultad</dt>
            <dd>{{ difficultyLabel(challengeDifficulty) }}</dd>
          </div>
        }
      </dl>

      <h3 class="context-panel__subtitle">Recursos habilitados</h3>
      @if (hasResources()) {
        <ul class="context-panel__resources">
          @for (resource of resources(); track resource) {
            <li>{{ resource }}</li>
          }
        </ul>
      } @else {
        <p class="context-panel__empty">No hay recursos adicionales para mostrar.</p>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .context-panel {
        display: grid;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
      }

      .context-panel__title,
      .context-panel__subtitle {
        margin: 0;
      }

      .context-panel__statement {
        margin: 0;
        white-space: pre-wrap;
      }

      .context-panel__meta {
        display: flex;
        flex-wrap: wrap;
        gap: 1.5rem;
        margin: 0;
      }

      .context-panel__item dt {
        font-size: 0.75rem;
        text-transform: uppercase;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .context-panel__item dd {
        margin: 0;
        font-weight: 600;
      }

      .context-panel__resources {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding-left: 1.25rem;
        word-break: break-all;
      }

      .context-panel__empty {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptContextPanelComponent {
  /**
   * Statement of the challenge being solved.
   */
  readonly statement = input.required<string>();

  /**
   * Practical modality configured for the challenge.
   */
  readonly modality = input.required<ChallengeType>();

  /**
   * Programming language of the challenge.
   */
  readonly language = input.required<ProgrammingLanguage>();

  /**
   * Difficulty of the challenge, when available.
   */
  readonly difficulty = input<Difficulty | undefined>();

  /**
   * Paths of the workspace files the student is enabled to see, in the same
   * order they were loaded. They are the only resources exposed here: the
   * challenge repository references stay hidden from the student.
   */
  readonly resources = input<readonly string[]>([]);

  /**
   * Human-readable label for the modality.
   */
  readonly modalityLabel = computed(
    () => PRACTICAL_MODALITY_LABELS[this.modality()] ?? this.modality(),
  );

  /**
   * Human-readable label for the language.
   */
  readonly languageLabel = computed(
    () => PROGRAMMING_LANGUAGE_LABELS[this.language()] ?? this.language(),
  );

  /**
   * Whether any enabled resource is available to display.
   */
  readonly hasResources = computed(() => this.resources().length > 0);

  /**
   * Human-readable label for a difficulty value.
   * @param difficulty difficulty to label
   * @returns the localized label
   */
  difficultyLabel(difficulty: Difficulty): string {
    return DIFFICULTY_LABELS[difficulty] ?? difficulty;
  }
}
