import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericCallout } from '@2026-p4-fe/ui';

import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';

/**
 * Purchase confirmation area shown in the offer detail modal (US-138).
 *
 * Presentational component: the container owns the order request, decides when
 * the purchase is processing or blocked, and translates failures into `errorMessage`.
 */
@Component({
  selector: 'app-offer-purchase',
  standalone: true,
  imports: [GenericCallout, PurchaseButtonComponent],
  template: `
    @if (errorMessage(); as message) {
      <generic-callout tone="red" title="No pudimos completar la compra">
        <p>{{ message }}</p>
      </generic-callout>
    }

    <app-purchase-button
      label="Confirmar compra"
      [processing]="processing()"
      [disabled]="disabled()"
      (purchase)="purchase.emit()"
    />
  `,
  styles: `
    :host {
      display: grid;
      flex: 1;
      justify-items: end;
      gap: 0.75rem;
    }

    generic-callout {
      justify-self: stretch;
    }

    p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPurchaseComponent {
  /** True while the order request is in flight or the order is PROCESSING. */
  readonly processing = input(false);

  /** Blocks the purchase for other reasons (e.g. unavailable offer, another purchase running). */
  readonly disabled = input(false);

  /** Student-facing reason of the last failed attempt, if any. */
  readonly errorMessage = input<string | null>(null);

  /** Emitted when the student confirms the purchase. */
  readonly purchase = output<void>();
}
