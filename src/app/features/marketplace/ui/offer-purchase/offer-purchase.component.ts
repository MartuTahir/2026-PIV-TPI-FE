import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { describePrice } from '../../data-access/offer-effect.text';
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
  imports: [GenericButton, GenericCallout, PurchaseButtonComponent, TPipe],
  template: `
    @if (errorMessage(); as message) {
      <generic-callout tone="danger" [title]="'marketplace.shop.purchaseFailedTitle' | t">
        <p>{{ message }}</p>
      </generic-callout>
    }

    <div class="actions">
      <generic-button variant="quiet" size="md" (click)="cancelled.emit()">
        {{ 'marketplace.shop.cancel' | t }}
      </generic-button>
      <app-purchase-button
        [label]="label()"
        [processing]="processing()"
        [disabled]="disabled()"
        (purchase)="purchase.emit()"
      />
    </div>
  `,
  styles: `
    :host {
      display: grid;
      flex: 1;
      gap: 0.75rem;
    }

    generic-callout {
      justify-self: stretch;
    }

    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPurchaseComponent {
  private readonly i18n = inject(I18nPort);

  /** True while the order request is in flight or the order is PROCESSING. */
  readonly processing = input(false);

  /** Blocks the purchase for other reasons (e.g. unavailable offer, another purchase running). */
  readonly disabled = input(false);

  /** Student-facing reason of the last failed attempt, if any. */
  readonly errorMessage = input<string | null>(null);

  /** Price in coins, shown on the confirm action. */
  readonly price = input<number | null>(null);

  /** Emitted when the student confirms the purchase. */
  readonly purchase = output<void>();

  /** Emitted when the student backs out from the modal. */
  readonly cancelled = output<void>();

  protected readonly label = computed(() => {
    this.i18n.lang();
    const price = this.price();
    return price === null
      ? this.i18n.t('marketplace.shop.confirmPurchase')
      : this.i18n.t('marketplace.shop.buyFor', { price: describePrice(this.i18n, price) });
  });
}
