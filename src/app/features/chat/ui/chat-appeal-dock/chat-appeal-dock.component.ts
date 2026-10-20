import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { AppealReviewState } from '../../data-access/appeal-review-state.service';
import { ChatService } from '../../data-access/chat.service';
import { LocalChatMessage } from '../../data-access/chat.models';
import {
  ChatMessageAppealFormComponent,
  ChatMessageAppealPayload,
} from '../chat-message-appeal-form/chat-message-appeal-form.component';

/**
 * Opens the appeal form and sends the review request. The page projects it into the chat view
 * right above the composer, so the form sits in the conversation instead of a modal.
 * The bubble only needs to hand over the blocked message id.
 */
@Component({
  selector: 'app-chat-appeal-dock',
  standalone: true,
  imports: [ChatMessageAppealFormComponent],
  // Out of the layout while no appeal is being written, so it adds no gap above the composer.
  host: { '[attr.hidden]': 'message() ? null : ""' },
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    @if (message(); as current) {
      <app-chat-message-appeal-form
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
  private readonly injector = inject(Injector);

  /** The "Apelar" action that opened the form, where the focus goes back when it closes. */
  private returnFocusTo: HTMLElement | null = null;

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
    const active = document.activeElement;
    this.returnFocusTo = active instanceof HTMLElement ? active : null;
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
    this.restoreFocus();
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
        this.restoreFocus();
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

  /** Back to the "Apelar" action, when it is still on screen after the form closes. */
  private restoreFocus(): void {
    const target = this.returnFocusTo;
    this.returnFocusTo = null;
    if (!target) return;
    afterNextRender(
      () => {
        if (target.isConnected) target.focus();
      },
      { injector: this.injector },
    );
  }
}
