import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';

/**
 * Presentational cancel order control and confirmation dialog (US-9734).
 *
 * Appears next to the order status when an order is cancellable. Clicking the trigger
 * button opens a GenericModal asking for confirmation before dispatching the mutation.
 */
@Component({
  selector: 'app-cancel-order',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericModal, TPipe],
  template: `
    @if (cancellable()) {
      <div class="cancel-trigger">
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="cancelling()"
          (click)="openConfirm()"
        >
          {{
            cancelling()
              ? ('marketplace.cancelOrder.cancelling' | t)
              : ('marketplace.cancelOrder.button' | t)
          }}
        </generic-button>
      </div>
    }

    @if (notice(); as message) {
      <div class="cancel-notice" role="status" aria-live="polite">
        <p>{{ message }}</p>
      </div>
    }

    <generic-modal
      [(open)]="isConfirmOpen"
      [title]="'marketplace.cancelOrder.confirmTitle' | t"
      size="sm"
    >
      <p class="confirm-body">
        {{ 'marketplace.cancelOrder.confirmBody' | t }}
      </p>

      <div footer class="confirm-actions">
        <generic-button
          cdkFocusInitial
          variant="ghost"
          size="sm"
          [disabled]="cancelling()"
          (click)="closeConfirm()"
        >
          {{ 'marketplace.cancelOrder.keepOrder' | t }}
        </generic-button>
        <!-- ui-review: danger variant confirms the destructive cancellation action -->
        <generic-button
          variant="danger"
          size="sm"
          [disabled]="cancelling()"
          (click)="confirmCancel()"
        >
          {{
            cancelling()
              ? ('marketplace.cancelOrder.cancelling' | t)
              : ('marketplace.cancelOrder.confirmButton' | t)
          }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styleUrl: './cancel-order.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CancelOrderComponent {
  /** Identifier of the order to cancel. */
  readonly orderId = input.required<string | number>();

  /** True while the order is in a cancellable status. */
  readonly cancellable = input(false);

  /** True while the cancellation request is in flight. */
  readonly cancelling = input(false);

  /** Error or informative notice to announce politely. */
  readonly notice = input<string | null>(null);

  /** Emitted when the student confirms cancellation in the modal. */
  readonly cancelConfirmed = output<string | number>();

  /** Modal visibility state. */
  readonly isConfirmOpen = signal(false);

  openConfirm(): void {
    if (!this.cancelling()) {
      this.isConfirmOpen.set(true);
    }
  }

  closeConfirm(): void {
    this.isConfirmOpen.set(false);
  }

  confirmCancel(): void {
    if (this.cancelling()) {
      return;
    }
    this.cancelConfirmed.emit(this.orderId());
    this.closeConfirm();
  }
}
