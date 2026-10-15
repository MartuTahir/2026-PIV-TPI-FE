import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { KeyHintComponent } from '../key-hint/key-hint.component';

/**
 * Purchase button for Marketplace offers (US-139 · Task #988).
 *
 * While the order is PROCESSING (`processing = true`) the button:
 * - is disabled (UX-only protection against double clicks),
 * - shows the institutional progress spinner next to its label,
 * - announces its state once through a polite live region. The spinner is hidden
 *   from assistive technology so the state is not announced twice.
 *
 * It is a native `<button>` styled by the kit (`genericButton`) so it can carry
 * `aria-keyshortcuts` and `cdkFocusInitial`, which `<generic-button>` does not forward.
 *
 * Presentational component: the container decides when processing starts and ends
 * (e.g. with `OrderStatusStreamService`). It does not replace the backend
 * idempotency protection (tasks #986 and #987).
 */
@Component({
  selector: 'app-purchase-button',
  standalone: true,
  imports: [GenericButtonStyle, GenericSpinner, KeyHintComponent, TPipe],
  template: `
    <button
      genericButton
      variant="primary"
      size="md"
      type="button"
      [disabled]="isDisabled()"
      [attr.aria-keyshortcuts]="keyShortcut()"
      [attr.cdkFocusInitial]="initialFocus() && !isDisabled() ? '' : null"
      (click)="onClick()"
    >
      @if (processing()) {
        <span aria-hidden="true"><generic-spinner size="sm" /></span>
      }
      {{ label() }}
      @if (keyHint(); as hint) {
        <app-key-hint [key]="hint" />
      }
    </button>

    <span class="visually-hidden" aria-live="polite">
      @if (processing()) {
        {{ 'marketplace.shop.processing' | t }}
      }
    </span>
  `,
  styles: [
    `
      :host {
        position: relative;
        display: inline-block;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseButtonComponent {
  /** True while the order is PROCESSING. */
  readonly processing = input(false);

  /** Disables the button for other reasons (e.g. inactive offer). */
  readonly disabled = input(false);

  /** Button text. */
  readonly label = input('Comprar');

  /** Keyboard shortcut that also triggers the purchase, as `aria-keyshortcuts` expects it. */
  readonly keyShortcut = input<string | null>(null);

  /** Visible name of that shortcut, shown as a chip after the label. */
  readonly keyHint = input<string | null>(null);

  /** Marks the button as the element an overlay focuses first while it is enabled. */
  readonly initialFocus = input(false);

  /** Emitted when the student confirms the purchase. */
  readonly purchase = output<void>();

  protected readonly isDisabled = computed(() => this.processing() || this.disabled());

  protected onClick(): void {
    // Defensive guard: ignore any click that still reaches the host while disabled.
    if (this.isDisabled()) {
      return;
    }
    this.purchase.emit();
  }
}
