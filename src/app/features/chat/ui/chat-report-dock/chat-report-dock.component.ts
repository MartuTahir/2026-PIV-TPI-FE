import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import {
  ChatMessageReportModalComponent,
  ChatMessageReportSubmitPayload,
} from '../chat-message-report-modal/chat-message-report-modal.component';

/**
 * Dock component managing the chat message reporting lifecycle.
 * Coordinates modal state, HTTP submission with ChatReportsService, and user feedback.
 */
@Component({
  selector: 'app-chat-report-dock',
  standalone: true,
  imports: [ChatMessageReportModalComponent],
  template: `
    @if (targetMessageId(); as id) {
      <app-chat-message-report-modal
        [messageId]="id"
        [submitting]="submitting()"
        [requestError]="error()"
        (submitted)="submit($event)"
        (cancelled)="close()"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatReportDockComponent {
  private readonly reportsService = inject(ChatReportsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly targetMessageId = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly error = signal('');
  private readonly reportedIds = signal<readonly string[]>([]);

  isReported(messageId: string): boolean {
    return this.reportedIds().includes(messageId);
  }

  open(messageId: string): void {
    if (!messageId || this.isReported(messageId)) {
      return;
    }
    this.error.set('');
    this.targetMessageId.set(messageId);
  }

  close(): void {
    if (this.submitting()) {
      return;
    }
    this.targetMessageId.set(null);
    this.error.set('');
  }

  submit(submitPayload: ChatMessageReportSubmitPayload): void {
    this.submitting.set(true);
    this.error.set('');

    this.reportsService.createReport(submitPayload.messageId, submitPayload.payload).subscribe({
      next: () => {
        this.reportedIds.update(ids =>
          ids.includes(submitPayload.messageId) ? ids : [...ids, submitPayload.messageId],
        );
        this.toast.success(this.i18n.t('chat.report.successToast'));
        this.targetMessageId.set(null);
        this.submitting.set(false);
      },
      error: (error: unknown) => {
        const isConflict = error instanceof HttpErrorResponse && error.status === 409;
        if (isConflict) {
          this.reportedIds.update(ids =>
            ids.includes(submitPayload.messageId) ? ids : [...ids, submitPayload.messageId],
          );
          this.error.set(this.i18n.t('chat.report.errorConflict'));
        } else {
          this.error.set(this.i18n.t('chat.report.errorGeneric'));
        }
        this.submitting.set(false);
      },
    });
  }
}
