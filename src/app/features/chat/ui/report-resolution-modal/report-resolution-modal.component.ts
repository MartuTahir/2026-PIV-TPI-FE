import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  ButtonVariant,
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportPayload,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';

/**
 * Accessible dialog component enabling professors to resolve reported message incidents
 * by either confirming sanction (ACCEPTED) or dismissing the report (REJECTED), with
 * optional pedagogical feedback up to 500 characters.
 */
@Component({
  selector: 'app-report-resolution-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericModal,
    GenericButton,
    GenericCallout,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-modal
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      [size]="'md'"
      [dismissable]="!isSubmitting()"
      [closeLabel]="'chat.moderationQueue.closeModal' | t"
    >
      <div class="resolution-modal-body">
        <!-- Error Alert if API call fails -->
        @if (errorMessage()) {
          <div class="resolution-modal-alert">
            <generic-callout tone="red" [title]="'chat.moderationQueue.resolveErrorTitle' | t">
              <p>{{ errorMessage() }}</p>
            </generic-callout>
          </div>
        }

        <!-- Report Summary Context -->
        @if (report(); as item) {
          <div
            class="resolution-modal-summary"
            role="region"
            [attr.aria-label]="'chat.moderationQueue.reportedMessage' | t"
          >
            <div class="resolution-modal-summary-row">
              <span class="resolution-modal-summary-label">
                {{ 'chat.moderationQueue.author' | t }}:
              </span>
              <strong class="resolution-modal-summary-val">{{ item.authorName }}</strong>
            </div>
            <div class="resolution-modal-summary-row">
              <span class="resolution-modal-summary-label">
                {{ 'chat.moderationQueue.reportedBy' | t }}:
              </span>
              <span class="resolution-modal-summary-val">{{ item.reporterName }}</span>
            </div>
            <div class="resolution-modal-summary-row">
              <span class="resolution-modal-summary-label">
                {{ 'chat.moderationQueue.reportedMessage' | t }}:
              </span>
              <span class="resolution-modal-summary-msg">"{{ item.reportedContent }}"</span>
            </div>
          </div>
        }

        <!-- Pedagogical / Resolution Feedback (Optional, up to 500 chars) -->
        <div class="resolution-modal-field">
          <generic-textarea
            [label]="'chat.moderationQueue.resolutionCommentLabel' | t"
            [hint]="'chat.moderationQueue.resolutionCommentHint' | t"
            [placeholder]="'chat.moderationQueue.resolutionCommentPlaceholder' | t"
            [rows]="4"
            [showCount]="true"
            [maxLength]="500"
            [error]="isCommentTooLong() ? ('chat.moderationQueue.resolutionCommentError' | t) : ''"
            [disabled]="isSubmitting()"
            [(value)]="comment"
          />
        </div>
      </div>

      <!-- Modal Footer with Accessible Controls -->
      <div footer class="resolution-modal-footer">
        <generic-button
          variant="ghost"
          size="md"
          type="button"
          [disabled]="isSubmitting()"
          (click)="onCancel()"
        >
          {{ 'chat.report.cancel' | t }}
        </generic-button>

        <generic-button
          [variant]="confirmButtonVariant()"
          size="md"
          type="button"
          [disabled]="!isFormValid() || isSubmitting()"
          (click)="onSubmit()"
        >
          {{
            isSubmitting() ? ('chat.moderationQueue.submittingVerdict' | t) : confirmButtonLabel()
          }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styleUrl: './report-resolution-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportResolutionModalComponent {
  private readonly reportsService = inject(ChatReportsService);
  private readonly i18n = inject(I18nPort);

  readonly open = model<boolean>(false);

  /** The reported item being evaluated. */
  readonly report = input<ProfessorReportQueueItem | null>(null);

  /** Verdict action: ACCEPTED (confirm sanction) or REJECTED (dismiss report). */
  readonly action = input<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Emitted upon successful verdict resolution via HTTP service. */
  readonly resolved = output<ResolveReportResult>();

  /** Emitted when the dialog is cancelled or closed without submitting. */
  readonly cancelled = output<void>();

  /** Pedagogical comment/justification entered by the teacher. */
  readonly comment = signal<string>('');

  /** Submission loading indicator. */
  readonly isSubmitting = signal<boolean>(false);

  /** Error message from server rejection or connection fault. */
  readonly errorMessage = signal<string | null>(null);

  /** Whether the action confirms sanction. */
  readonly isSanction = computed(() => this.action() === 'ACCEPTED');

  /** Dynamic title based on verdict action. */
  readonly modalTitle = computed(() => {
    return this.isSanction()
      ? this.i18n.t('chat.moderationQueue.modalSanctionTitle')
      : this.i18n.t('chat.moderationQueue.modalDismissTitle');
  });

  /** Dynamic subtitle explaining consequences. */
  readonly modalSubtitle = computed(() => {
    return this.isSanction()
      ? this.i18n.t('chat.moderationQueue.modalSanctionSubtitle')
      : this.i18n.t('chat.moderationQueue.modalDismissSubtitle');
  });

  /** Dynamic label for the submission button. */
  readonly confirmButtonLabel = computed(() => {
    return this.isSanction()
      ? this.i18n.t('chat.moderationQueue.actionBlock')
      : this.i18n.t('chat.moderationQueue.actionDismiss');
  });

  /** Button variant according to verdict severity. */
  readonly confirmButtonVariant = computed<ButtonVariant>(() => {
    return this.isSanction() ? 'danger' : 'secondary';
  });

  /** Trimmed character length of the comment. */
  readonly trimmedLength = computed(() => this.comment().trim().length);

  /** Whether the comment exceeds the 500-char maximum. */
  readonly isCommentTooLong = computed(() => this.trimmedLength() > 500);

  /** Form validity check. */
  readonly isFormValid = computed(
    () => !this.isCommentTooLong() && this.report() !== null && this.action() !== null,
  );

  /** Updates comment signal on user input. */
  onCommentInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.comment.set(target.value);
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }
  }

  /** Syncs modal open status with parent and resets state if closed externally. */
  onOpenChange(isOpen: boolean): void {
    this.open.set(isOpen);
    if (!isOpen) {
      this.resetState();
      this.cancelled.emit();
    }
  }

  /** Closes the modal and emits cancellation. */
  onCancel(): void {
    if (this.isSubmitting()) {
      return;
    }
    this.open.set(false);
    this.resetState();
    this.cancelled.emit();
  }

  /** Submits the resolution verdict to the backend. */
  onSubmit(): void {
    const reportItem = this.report();
    const verdict = this.action();

    if (!reportItem || !verdict || !this.isFormValid() || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const comment = this.comment().trim() || undefined;
    const payload: ResolveReportPayload = {
      resolution: verdict,
      comment,
      notes: comment,
      resolutionNotes: comment,
    };

    this.reportsService.resolveReport(reportItem.reportId, payload).subscribe({
      next: result => {
        this.isSubmitting.set(false);
        this.open.set(false);
        this.resetState();
        this.resolved.emit(result);
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        const detail =
          err instanceof Error ? err.message : this.i18n.t('chat.moderationQueue.resolveError');
        this.errorMessage.set(detail);
      },
    });
  }

  private resetState(): void {
    this.comment.set('');
    this.isSubmitting.set(false);
    this.errorMessage.set(null);
  }
}
