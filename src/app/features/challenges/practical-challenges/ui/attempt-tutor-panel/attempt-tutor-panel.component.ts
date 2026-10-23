import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { MascotComponent, MascotMood } from '../../../../../core/ui/mascot/mascot.component';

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
  imports: [GenericButton, GenericCallout, GenericChat, GenericTextarea, MascotComponent, TPipe],
  template: `
    <aside class="tutor-panel" [attr.aria-label]="'practicalUi.tutor.ariaLabel' | t">
      <header class="tutor-panel__header">
        <div class="tutor-panel__brand">
          <!-- Decorative: the status, the limit and the errors have their own text. -->
          <app-mascot inline class="tutor-panel__mascot" [mood]="mood()" />
          <div class="tutor-panel__heading">
            <h2 class="tutor-panel__title">{{ 'practicalUi.tutor.title' | t }}</h2>
            <p class="tutor-panel__subtitle">{{ 'practicalUi.tutor.subtitle' | t }}</p>
          </div>
        </div>
        <generic-button variant="ghost" size="sm" (click)="closed.emit()">
          {{ 'practicalUi.tutor.hide' | t }}
        </generic-button>
      </header>

      <div #history class="tutor-panel__history">
        <generic-chat [name]="'practicalUi.tutor.name' | t" tone="gold" [messages]="messages()" />
        @if (sending()) {
          <div
            class="tutor-panel__thinking"
            role="status"
            [attr.aria-label]="'practicalUi.tutor.thinkingAria' | t"
          >
            <span class="tutor-panel__thinking-label">{{ 'practicalUi.tutor.thinking' | t }}</span>
            <span class="tutor-panel__dots" aria-hidden="true">
              <span class="tutor-panel__dot"></span>
              <span class="tutor-panel__dot"></span>
              <span class="tutor-panel__dot"></span>
            </span>
          </div>
        }

        @if (usageLimitReached()) {
          <div class="tutor-panel__limit" role="status" aria-live="polite">
            <generic-callout tone="warning" [title]="'practicalUi.tutor.limitTitle' | t">
              <p>{{ 'practicalUi.tutor.limitBody' | t }}</p>
            </generic-callout>
          </div>
        }
      </div>

      @if (error(); as message) {
        <div class="tutor-panel__error">
          <generic-callout tone="danger" [title]="'practicalUi.tutor.errorTitle' | t">
            <p>{{ message }}</p>
          </generic-callout>
        </div>
      }

      <div class="tutor-panel__composer">
        <generic-textarea
          [label]="'practicalUi.tutor.questionLabel' | t"
          [placeholder]="'practicalUi.tutor.placeholder' | t"
          [rows]="4"
          [maxLength]="maxQuestionLength"
          [showCount]="true"
          [disabled]="disabled() || sending() || usageLimitReached()"
          [value]="draft()"
          (valueChange)="draft.set($event)"
          (keydown.control.enter)="$event.preventDefault(); submitQuestion()"
        />

        <div class="tutor-panel__actions">
          <p class="tutor-panel__hint">{{ composerHint() }}</p>
          <generic-button
            variant="primary"
            size="sm"
            [disabled]="!canSubmit()"
            (click)="submitQuestion()"
          >
            {{ (sending() ? 'practicalUi.tutor.sending' : 'practicalUi.tutor.send') | t }}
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
        border-radius: var(--tpi-radius-md);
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

      .tutor-panel__brand {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-width: 0;
      }

      .tutor-panel__mascot {
        width: 2.75rem;
        flex: none;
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

      .tutor-panel__thinking {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding: 0.5rem 0.875rem;
        border-radius: var(--tpi-radius-md);
        background: var(--tpi-surface-alt);
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.8125rem;
      }

      .tutor-panel__dots {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
      }

      .tutor-panel__dot {
        width: 0.375rem;
        height: 0.375rem;
        border-radius: 50%;
        background-color: var(--tpi-warning);
        animation: tutor-bounce 1.4s infinite ease-in-out both;
      }

      .tutor-panel__dot:nth-child(1) {
        animation-delay: -0.32s;
      }

      .tutor-panel__dot:nth-child(2) {
        animation-delay: -0.16s;
      }

      @keyframes tutor-bounce {
        0%,
        80%,
        100% {
          transform: scale(0.4);
          opacity: 0.4;
        }
        40% {
          transform: scale(1);
          opacity: 1;
        }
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
        background: var(--tpi-surface-alt);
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
  protected readonly i18n = inject(I18nPort);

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
   * Whether a question is currently in flight to the tutor backend.
   */
  readonly sending = input(false);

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
    () =>
      !this.disabled() &&
      !this.sending() &&
      !this.usageLimitReached() &&
      this.draft().trim().length > 0,
  );

  /**
   * How the mascot looks: switched off at the usage limit, thinking while a question is in
   * flight, startled by the error of the last one and resting otherwise.
   */
  readonly mood = computed<MascotMood>(() => {
    if (this.usageLimitReached()) {
      return 'offline';
    }
    if (this.sending()) {
      return 'thinking';
    }
    return this.error() ? 'oops' : 'idle';
  });

  /**
   * Contextual explanation shown next to the submit action.
   */
  readonly composerHint = computed(() => {
    this.i18n.lang();
    if (this.disabled()) {
      return this.i18n.t('practicalUi.tutor.hintSubmitted');
    }
    if (this.usageLimitReached()) {
      return this.i18n.t('practicalUi.tutor.hintLimit');
    }
    if (this.sending()) {
      return this.i18n.t('practicalUi.tutor.hintSending');
    }
    return this.i18n.t('practicalUi.tutor.hintDefault');
  });

  private readonly historyContainer = viewChild<ElementRef<HTMLDivElement>>('history');

  constructor() {
    effect(() => {
      this.messages();
      this.sending();
      const container = this.historyContainer()?.nativeElement;
      if (container) {
        queueMicrotask(() => {
          container.scrollTop = container.scrollHeight;
        });
      }
    });
  }

  /**
   * Emits the normalized question and clears the composer.
   */
  submitQuestion(): void {
    const question = this.draft().trim();
    if (!question || this.disabled() || this.sending() || this.usageLimitReached()) {
      return;
    }
    this.questionSubmitted.emit(question);
    this.draft.set('');
  }
}
