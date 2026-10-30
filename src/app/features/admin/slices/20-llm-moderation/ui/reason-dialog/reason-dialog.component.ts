import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { CORPUS_LIMITS } from '../../data-access/moderation.models';
import { focusFirstInvalid } from '../focus-first-invalid';

/** What the admin wrote to confirm. */
export interface ReasonAnswer {
  readonly reason: string;
  readonly exceptionReason: string | null;
}

/**
 * Confirmation of a moderation change that the service records with a reason: deleting a corpus
 * case, activating or rolling back a policy version. When the version does not pass its exam the
 * dialog also asks for the exception, the only way the service lets it rule.
 *
 * A modal on purpose (overlays skill §1.1): the action is global or irreversible and cannot
 * proceed without the reason, which `GenericConfirmModal` has no field for.
 */
@Component({
  selector: 'app-reason-dialog',
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './reason-dialog.component.html',
  styleUrl: './reason-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReasonDialogComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly heading = input.required<string>();
  /** Consequence of the action, in plain language. */
  readonly message = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly reasonLabel = input<string>('');
  readonly reasonHint = input<string>('');
  /** Red confirm button and focus starting on cancel. */
  readonly destructive = input(false);
  /** Ask for the exception reason too (the exam does not meet the target). */
  readonly askException = input(false);
  readonly exceptionHint = input<string>('');
  readonly busy = input(false);
  /** Failure of the last attempt, already in plain language. */
  readonly error = input<string | null>(null);

  readonly confirmed = output<ReasonAnswer>();
  readonly cancelled = output<void>();

  readonly limit = CORPUS_LIMITS.reason;
  readonly reason = signal('');
  readonly exception = signal('');
  readonly submitted = signal(false);

  readonly reasonError = computed(() =>
    this.submitted() && !this.reason().trim()
      ? this.i18n.t('admin.moderation.dialog.reasonRequired')
      : '',
  );

  readonly exceptionError = computed(() =>
    this.submitted() && this.askException() && !this.exception().trim()
      ? this.i18n.t('admin.moderation.dialog.exceptionRequired')
      : '',
  );

  confirm(): void {
    this.submitted.set(true);
    if (this.reasonError() || this.exceptionError()) {
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    this.confirmed.emit({
      reason: this.reason().trim(),
      exceptionReason: this.askException() ? this.exception().trim() : null,
    });
  }

  close(): void {
    if (!this.busy()) this.cancelled.emit();
  }
}
