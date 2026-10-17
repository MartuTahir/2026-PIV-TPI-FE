import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

/** Maximum length of the notice reason, mirrored from the backend contract. */
export const NOTICE_REASON_MAX_LENGTH = 500;

/**
 * Accessible modal to send a manual pedagogical notice. It owns the reason and the sending state;
 * the page owns the call, so this component only emits the confirmed payload.
 */
@Component({
  selector: 'app-manual-notice-modal',
  imports: [GenericModal, GenericTextarea, GenericButton, OverlayFocusDirective, TPipe],
  templateUrl: './manual-notice-modal.component.html',
  styleUrl: './manual-notice-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManualNoticeModalComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the modal is on screen. */
  readonly open = input(false);

  /** Student the notice goes to (name shown, never the id). */
  readonly studentName = input('');

  /** Whether a submission is in flight. */
  readonly sending = input(false);

  /** Emitted with the trimmed reason when the teacher confirms. */
  readonly confirmed = output<string>();

  /** Emitted when the teacher closes the modal. */
  readonly closed = output<void>();

  /** Reason typed by the teacher. */
  readonly reason = signal('');

  /** Whether the teacher already tried to send, to show the error at the right time. */
  readonly attempted = signal(false);

  /** Maximum length, exposed for the template. */
  readonly maxLength = NOTICE_REASON_MAX_LENGTH;

  /** Error of the reason field, empty when the value is valid. */
  readonly reasonError = signal('');

  constructor() {
    // Clear the field every time the modal opens, so a leftover reason is never resent.
    effect(() => {
      if (this.open()) {
        this.reason.set('');
        this.attempted.set(false);
        this.reasonError.set('');
      }
    });
  }

  /** Validates and emits the reason when the teacher confirms. */
  submit(): void {
    this.attempted.set(true);
    const trimmed = this.reason().trim();
    if (trimmed === '') {
      this.reasonError.set(this.i18n.t('admin.teacherPanel.notice.reasonRequired'));
      return;
    }
    if (trimmed.length > NOTICE_REASON_MAX_LENGTH) {
      this.reasonError.set(
        this.i18n.t('admin.teacherPanel.notice.reasonTooLong', { max: NOTICE_REASON_MAX_LENGTH }),
      );
      return;
    }
    this.reasonError.set('');
    this.confirmed.emit(trimmed);
  }

  /** Clears the field error as the teacher types. */
  onReasonChange(value: string): void {
    this.reason.set(value);
    if (this.attempted() && value.trim() !== '') {
      this.reasonError.set('');
    }
  }

  /** Closes the modal. */
  onCancel(): void {
    this.closed.emit();
  }
}
