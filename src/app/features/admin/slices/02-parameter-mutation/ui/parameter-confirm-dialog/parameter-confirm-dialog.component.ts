import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/**
 * Blocking question shown while a parameter is being edited: the admin must accept or go back.
 * The message is projected, so the same dialog serves the warning about a suspicious value and
 * the guard against closing the panel with changes that were not saved. Both are the "blocking
 * decision" exception of the `overlays-and-disclosure` skill, so it stays a `GenericModal`.
 *
 * The safe option (cancel) takes the initial focus, and `Esc`, the backdrop and the close button
 * all behave as that safe option.
 */
@Component({
  selector: 'app-parameter-confirm-dialog',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericModal],
  template: `
    <generic-modal [open]="true" [title]="title()" size="md" (closed)="cancelled.emit()">
      <div class="dialog-message">
        <ng-content />
      </div>

      <div class="actions">
        <generic-button cdkFocusInitial type="button" variant="ghost" (click)="cancelled.emit()">
          {{ cancelLabel() }}
        </generic-button>
        <generic-button type="button" [variant]="confirmVariant()" (click)="confirmed.emit()">
          {{ confirmLabel() }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .dialog-message {
      display: grid;
      gap: 0.75rem;
      color: var(--tpi-text);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 1rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterConfirmDialogComponent {
  /** Question or situation the dialog is about. */
  readonly title = input.required<string>();

  /** Label of the button that goes ahead with the action. */
  readonly confirmLabel = input.required<string>();

  /** Label of the safe button that goes back to editing. */
  readonly cancelLabel = input.required<string>();

  /** Look of the confirm button: `danger` when it throws something away. */
  readonly confirmVariant = input<'gold' | 'danger' | 'primary'>('gold');

  /** Emitted when the admin accepts and wants to go ahead. */
  readonly confirmed = output<void>();

  /** Emitted when the admin goes back, by the button, `Esc`, the backdrop or the close button. */
  readonly cancelled = output<void>();
}
