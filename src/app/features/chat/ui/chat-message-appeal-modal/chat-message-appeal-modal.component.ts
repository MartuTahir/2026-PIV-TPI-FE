import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { LocalChatMessage } from '../../data-access/chat.models';

const MIN_REASON_LENGTH = 10;
const MAX_REASON_LENGTH = 500;

/** Payload emitted when a student asks for professor review of a blocked message. */
export interface ChatMessageAppealPayload {
  readonly messageId: string;
  readonly reason: string;
}

/** Modal for requesting professor review of a blocked chat message. */
@Component({
  selector: 'app-chat-message-appeal-modal',
  standalone: true,
  imports: [
    TPipe,
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericTextarea,
  ],
  template: `
    <generic-modal
      [open]="true"
      [title]="'chat.appeal.title' | t"
      [subtitle]="'chat.appeal.subtitle' | t"
      tone="cyan"
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="appeal-form" (submit)="submit($event)" novalidate>
        <generic-callout tone="gold" [title]="'chat.appeal.reviewNoticeTitle' | t">
          <p>{{ 'chat.appeal.reviewNotice' | t }}</p>
        </generic-callout>

        @if (requestError()) {
          <generic-callout tone="red" [title]="'chat.appeal.errorTitle' | t">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-textarea
          [label]="'chat.appeal.reasonLabel' | t"
          [placeholder]="'chat.appeal.reasonPlaceholder' | t"
          [rows]="5"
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

        <div class="appeal-form__actions" footer>
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'chat.appeal.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="!canSubmit()">
            {{ (submitting() ? 'chat.appeal.submitting' : 'chat.appeal.submit') | t }}
          </generic-button>
        </div>
      </form>
    </generic-modal>
  `,
  styles: `
    .appeal-form {
      display: grid;
      gap: 1rem;
    }

    .appeal-form p {
      margin: 0;
    }

    .appeal-form__help {
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.875rem;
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
export class ChatMessageAppealModalComponent {
  private readonly i18n = inject(I18nPort);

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
