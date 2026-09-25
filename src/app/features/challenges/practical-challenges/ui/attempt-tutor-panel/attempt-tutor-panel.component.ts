import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericChat,
  GenericChatMessage,
  GenericTextarea,
} from '@2026-p4-fe/ui';

/**
 * Maximum length of one tutor question. It limits the local composer before the
 * real API contract adds its own validation rules.
 */
const MAX_QUESTION_LENGTH = 1000;

/**
 * Presentational chat panel shown next to the practical challenge editor. It
 * owns only the local composer state and emits trimmed questions to its parent;
 * backend communication and conversation persistence stay outside this UI
 * component.
 */
@Component({
  selector: 'app-attempt-tutor-panel',
  imports: [GenericButton, GenericCallout, GenericChat, GenericTextarea],
  template: `
    <aside class="tutor-panel" aria-label="Asistencia del tutor de IA">
      <header class="tutor-panel__header">
        <div class="tutor-panel__heading">
          <h2 class="tutor-panel__title">Asistencia de IA</h2>
          <p class="tutor-panel__subtitle">Pedí orientación sin recibir la solución final.</p>
        </div>
        <generic-button variant="ghost" size="sm" (click)="closed.emit()">Ocultar</generic-button>
      </header>

      <div class="tutor-panel__history">
        <generic-chat name="Tutor IA" tone="gold" [messages]="messages()" />

        @if (usageLimitReached()) {
          <div class="tutor-panel__limit" role="status" aria-live="polite">
            <generic-callout tone="gold" title="Límite de consultas alcanzado">
              <p>
                Alcanzaste el límite de consultas disponible. Podés continuar resolviendo y entregar
                el desafío normalmente.
              </p>
            </generic-callout>
          </div>
        }
      </div>

      @if (error(); as message) {
        <div class="tutor-panel__error">
          <generic-callout tone="red" title="No se pudo enviar la consulta">
            <p>{{ message }}</p>
          </generic-callout>
        </div>
      }

      <div class="tutor-panel__composer">
        <generic-textarea
          label="Tu consulta"
          placeholder="Escribí una duda concreta sobre tu resolución…"
          [rows]="4"
          [maxLength]="maxQuestionLength"
          [showCount]="true"
          [disabled]="disabled() || usageLimitReached()"
          [value]="draft()"
          (valueChange)="draft.set($event)"
          (keydown.control.enter)="$event.preventDefault(); submitQuestion()"
        />

        <div class="tutor-panel__actions">
          <p class="tutor-panel__hint">{{ composerHint() }}</p>
          <generic-button
            variant="gold"
            size="sm"
            [disabled]="!canSubmit()"
            (click)="submitQuestion()"
          >
            Enviar
          </generic-button>
        </div>
      </div>
    </aside>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
        height: 100%;
      }

      .tutor-panel {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto auto;
        height: 100%;
        min-height: 32rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        overflow: hidden;
      }

      .tutor-panel__header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 1rem;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .tutor-panel__heading {
        display: grid;
        gap: 0.25rem;
      }

      .tutor-panel__title,
      .tutor-panel__subtitle,
      .tutor-panel__hint {
        margin: 0;
      }

      .tutor-panel__title {
        font-size: 1rem;
      }

      .tutor-panel__subtitle,
      .tutor-panel__hint {
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.75rem;
        line-height: 1.4;
      }

      .tutor-panel__history {
        display: grid;
        gap: 1rem;
        min-height: 0;
        padding: 1rem;
        overflow-y: auto;
      }

      .tutor-panel__history generic-chat {
        width: 100%;
      }

      .tutor-panel__error {
        padding: 0 1rem 1rem;
      }

      .tutor-panel__error p {
        margin: 0;
      }

      .tutor-panel__limit p {
        margin: 0;
      }

      .tutor-panel__composer {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border-top: 1px solid var(--tpi-border, #e5e7eb);
        background: var(--tpi-surface-muted, #f3f4f6);
      }

      .tutor-panel__actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .tutor-panel__hint {
        max-width: 14rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptTutorPanelComponent {
  /**
   * Messages already available in the current attempt conversation.
   */
  readonly messages = input<GenericChatMessage[]>([]);

  /**
   * Error associated exclusively with the latest tutor submission.
   */
  readonly error = input<string | undefined>(undefined);

  /**
   * Whether the composer must reject new questions, for example after submit.
   */
  readonly disabled = input(false);

  /**
   * Whether the AI provider rejected further questions for reaching its usage
   * allowance. This state does not disable the practical challenge workspace.
   */
  readonly usageLimitReached = input(false);

  /**
   * Emitted when the student hides the tutor panel.
   */
  readonly closed = output<void>();

  /**
   * Emitted with a non-empty, trimmed question from the composer.
   */
  readonly questionSubmitted = output<string>();

  /**
   * Current text in the local composer.
   */
  readonly draft = signal('');

  /**
   * Maximum length exposed to the generic textarea.
   */
  readonly maxQuestionLength = MAX_QUESTION_LENGTH;

  /**
   * Whether the current draft can be submitted.
   */
  readonly canSubmit = computed(
    () => !this.disabled() && !this.usageLimitReached() && this.draft().trim().length > 0,
  );

  /**
   * Contextual explanation shown next to the submit action.
   */
  readonly composerHint = computed(() => {
    if (this.disabled()) {
      return 'El intento entregado queda disponible en modo lectura.';
    }
    return this.usageLimitReached()
      ? 'El límite del tutor fue alcanzado para este intento.'
      : 'También podés enviar con Ctrl + Enter.';
  });

  /**
   * Emits the normalized question and clears the composer.
   */
  submitQuestion(): void {
    const question = this.draft().trim();
    if (!question || this.disabled() || this.usageLimitReached()) {
      return;
    }
    this.questionSubmitted.emit(question);
    this.draft.set('');
  }
}
