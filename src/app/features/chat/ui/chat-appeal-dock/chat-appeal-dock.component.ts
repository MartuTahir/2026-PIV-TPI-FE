import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { AppealReviewState } from '../../data-access/appeal-review-state.service';
import { ChatService } from '../../data-access/chat.service';
import { LocalChatMessage } from '../../data-access/chat.models';
import {
  ChatMessageAppealModalComponent,
  ChatMessageAppealPayload,
} from '../chat-message-appeal-modal/chat-message-appeal-modal.component';

/**
 * Opens the existing appeal modal and sends the review request.
 * The bubble only needs to hand over the blocked message id.
 */
@Component({
  selector: 'app-chat-appeal-dock',
  standalone: true,
  imports: [ChatMessageAppealModalComponent],
  template: `
    @if (message(); as current) {
      <app-chat-message-appeal-modal
        [message]="current"
        [submitting]="submitting()"
        [requestError]="error()"
        (submitted)="submit($event)"
        (cancelled)="close()"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatAppealDockComponent {
  private readonly chat = inject(ChatService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly reviews = inject(AppealReviewState);

  readonly message = signal<LocalChatMessage | null>(null);
  readonly submitting = signal(false);
  readonly error = signal('');
  private readonly pending = signal<readonly string[]>([]);

  isPending(messageId: string): boolean {
    return this.pending().includes(messageId) || this.reviews.isPending(messageId);
  }

  isRemoved(messageId: string): boolean {
    return this.reviews.isRemoved(messageId);
  }

  open(messageId: string): void {
    if (!messageId || this.isPending(messageId)) {
      return;
    }
    this.error.set('');
    this.message.set({
      id: messageId,
      clientMessageId: messageId,
      channelId: '',
      authorId: '',
      text: '',
      status: 'BLOCKED',
      from: 'me',
      createdAt: new Date().toISOString(),
    });
  }

  close(): void {
    if (this.submitting()) {
      return;
    }
    this.message.set(null);
    this.error.set('');
  }

  submit(payload: ChatMessageAppealPayload): void {
    this.submitting.set(true);
    this.error.set('');
    this.chat.submitAppeal(payload.messageId, payload.reason).subscribe({
      next: () => {
        this.pending.update(ids =>
          ids.includes(payload.messageId) ? ids : [...ids, payload.messageId],
        );
        this.reviews.markPending(payload.messageId);
        this.toast.success(this.i18n.t('chat.appeal.successToast'));
        this.message.set(null);
        this.submitting.set(false);
      },
      error: (error: unknown) => {
        this.error.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? this.i18n.t('chat.appeal.errorConflict')
            : this.i18n.t('chat.appeal.errorGeneric'),
        );
        this.submitting.set(false);
      },
    });
  }
}
