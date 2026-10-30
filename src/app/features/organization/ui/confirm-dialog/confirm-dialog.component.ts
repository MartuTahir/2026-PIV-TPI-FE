import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';

/**
 * Confirmation with a visible Cancel button: the kit's `GenericConfirmModal` draws Cancel as plain
 * text, so this composes `GenericModal` with a `secondary` cancel and a `danger` or `primary` confirm.
 *
 * TODO(ui-kit): replace by `GenericConfirmModal` once its cancel button looks like a button.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [GenericButton, GenericModal, TPipe, OverlayFocusDirective],
  template: `
    @if (open()) {
      <generic-modal
        size="sm"
        [(open)]="open"
        [title]="title()"
        [closeLabel]="'common.actions.close' | t"
      >
        <p class="message">{{ message() }}</p>
        <div footer class="actions">
          <generic-button cdkFocusInitial variant="secondary" (click)="open.set(false)">
            {{ cancelLabel() }}
          </generic-button>
          <generic-button
            [variant]="destructive() ? 'danger' : 'primary'"
            (click)="confirmed.emit()"
          >
            {{ confirmLabel() }}
          </generic-button>
        </div>
      </generic-modal>
    }
  `,
  styles: `
    .message {
      margin: 0;
      color: var(--tpi-text-secondary);
      line-height: 1.5;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input.required<string>();
  readonly cancelLabel = input.required<string>();
  readonly destructive = input(false);
  readonly confirmed = output<void>();
}
