import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LocalChatMessage } from '../../data-access/chat.models';

const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;

let nextFormId = 0;

/** Payload emitted when a student asks for professor review of a blocked message. */
export interface ChatMessageAppealPayload {
  readonly messageId: string;
  readonly reason: string;
}

/**
 * Form for requesting professor review of a blocked chat message. It sits in the conversation,
 * right above the composer, instead of a modal: the chat stays in sight while the student writes.
 */
@Component({
  selector: 'app-chat-message-appeal-form',
  standalone: true,
  imports: [TPipe, GenericButton, GenericCallout, GenericTextarea],
  template: `
    <section class="appeal-form" [attr.aria-labelledby]="titleId">
      <div class="appeal-form__heading">
        <h3 class="appeal-form__title" [id]="titleId">{{ 'chat.appeal.title' | t }}</h3>
        <p class="appeal-form__subtitle">{{ 'chat.appeal.subtitle' | t }}</p>
      </div>

      <form
        class="appeal-form__body"
        novalidate
        (submit)="submit($event)"
        (keydown.escape)="onEscape($event)"
      >
        <generic-callout tone="warning" [title]="'chat.appeal.reviewNoticeTitle' | t">
          <p>{{ 'chat.appeal.reviewNotice' | t }}</p>
        </generic-callout>

        @if (requestError()) {
          <generic-callout tone="danger" [title]="'chat.appeal.errorTitle' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-textarea
          [label]="'chat.appeal.reasonLabel' | t"
          [placeholder]="'chat.appeal.reasonPlaceholder' | t"
          [rows]="4"
          [showCount]="true"
          [maxLength]="maxLength"
          [error]="reasonError()"
          [disabled]="submitting()"
          [(value)]="reason"
          (keydown.control.enter)="submitFromShortcut($event)"
        />

        <p class="appeal-form__help" aria-live="polite">
          {{ 'chat.appeal.help' | t }}
        </p>

        <div class="appeal-form__actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancel()"
          >
            {{ 'chat.appeal.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="!canSubmit()">
            {{ (submitting() ? 'chat.appeal.submitting' : 'chat.appeal.submit') | t }}
          </generic-button>
        </div>
      </form>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .appeal-form {
      display: grid;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
    }

    .appeal-form__heading {
      display: grid;
      gap: 0.25rem;
    }

    .appeal-form__title {
      margin: 0;
      font-size: var(--fs-ui);
      color: var(--tpi-text);
    }

    .appeal-form__body {
      display: grid;
      gap: 1rem;
    }

    .appeal-form p {
      margin: 0;
    }

    .appeal-form__subtitle,
    .appeal-form__help {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
      line-height: 1.35;
    }

    .appeal-form__actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.25rem;
    }

    @media (max-width: 32rem) {
      .appeal-form__actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMessageAppealFormComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Id of the heading that names the form. */
  protected readonly titleId = `chat-appeal-form-title-${nextFormId++}`;

  readonly message = input.required<LocalChatMessage>();
  readonly submitting = input(false);
  readonly requestError = input('');

  readonly submitted = output<ChatMessageAppealPayload>();
  readonly cancelled = output<void>();

  readonly reason = signal('');
  readonly hasSubmitted = signal(false);

  protected readonly maxLength = MAX_REASON_LENGTH;

  readonly trimmedReason = computed(() => this.reason().trim());
  readonly reasonError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const trimmedLength = this.trimmedReason().length;
    if (trimmedLength < MIN_REASON_LENGTH) {
      return this.i18n.t('chat.appeal.errorTooShort');
    }
    if (this.reason().length > MAX_REASON_LENGTH) {
      return this.i18n.t('chat.appeal.errorTooLong');
    }
    return '';
  });
  readonly canSubmit = computed(
    () =>
      !this.submitting() &&
      this.trimmedReason().length >= MIN_REASON_LENGTH &&
      this.reason().length <= MAX_REASON_LENGTH,
  );

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.submitReason();
  }

  constructor() {
    // The form opens from the "Apelar" action of a message: the focus follows it to the reason.
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    });
  }

  cancel(): void {
    if (this.submitting()) return;
    this.cancelled.emit();
  }

  /** Escape closes the form only, not the chat panel around it. */
  onEscape(event: Event): void {
    event.stopPropagation();
    this.cancel();
  }

  submitFromShortcut(event: Event): void {
    event.preventDefault();
    this.submitReason();
  }

  private submitReason(): void {
    this.hasSubmitted.set(true);
    if (!this.canSubmit()) return;

    this.submitted.emit({
      messageId: this.message().id,
      reason: this.trimmedReason(),
    });
  }
}
