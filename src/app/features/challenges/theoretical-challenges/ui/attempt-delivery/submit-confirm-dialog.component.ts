import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';

/**
 * "¿Seguro que querés entregar?": the confirmation before the delivery, with a warning that it
 * cannot be undone. It tells how many questions were left without an answer, and says nothing of
 * the sort when all of them have one. Focus starts on "Seguir respondiendo", the safe choice.
 */
@Component({
  selector: 'app-submit-confirm-dialog',
  imports: [GenericButton, GenericModal, OverlayFocusDirective, TPipe],
  template: `
    <generic-modal
      size="sm"
      [(open)]="open"
      [title]="'theoretical.attempt.confirm.title' | t"
      [closeLabel]="'theoretical.attempt.confirm.keep' | t"
      (closed)="cancelled.emit()"
    >
      <p class="note">{{ note() ?? ('theoretical.attempt.confirm.note' | t) }}</p>
      @if (unanswered() > 0) {
        <p class="unanswered" role="status">
          @if (unanswered() === 1) {
            {{ 'theoretical.attempt.confirm.unansweredOne' | t }}
          } @else {
            {{ 'theoretical.attempt.confirm.unansweredMany' | t: { count: unanswered() } }}
          }
        </p>
      }
      <div footer class="actions">
        <generic-button variant="ghost" cdkFocusInitial [disabled]="busy()" (click)="close()">
          {{ 'theoretical.attempt.confirm.keep' | t }}
        </generic-button>
        <generic-button variant="success" [disabled]="busy()" (click)="confirmed.emit()">
          {{ 'theoretical.attempt.confirm.confirm' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: [
    `
      .note {
        margin: 0;
      }

      .unanswered {
        margin: 0.75rem 0 0;
        font-weight: 600;
        color: var(--tpi-warning);
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.75rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmitConfirmDialogComponent {
  /** Whether the dialog is open (two-way). */
  readonly open = model(false);

  /** How many questions have no whole answer; 0 shows no warning. */
  readonly unanswered = input(0);

  /** What the dialog says instead of its usual warning (after the deadline), or null for the usual one. */
  readonly note = input<string | null>(null);

  /** Whether the delivery is on its way: both buttons wait. */
  readonly busy = input(false);

  /** The student confirmed the delivery. */
  readonly confirmed = output<void>();

  /** The student decided to keep answering. */
  readonly cancelled = output<void>();

  /** "Seguir respondiendo". */
  close(): void {
    this.open.set(false);
    this.cancelled.emit();
  }
}
