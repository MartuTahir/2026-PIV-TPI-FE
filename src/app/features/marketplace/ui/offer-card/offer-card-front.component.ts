import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCoinCounter, GenericIcon } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';
import { OfferCardView } from './offer-card-view';

@Component({
  selector: 'app-offer-card-front',
  imports: [GenericBadge, GenericButton, GenericCoinCounter, GenericIcon, PurchaseButtonComponent],
  template: `
    <div class="offer-art" aria-hidden="true">
      <span class="icon-frame">
        <generic-icon [name]="view().icon" [size]="42" />
      </span>
    </div>

    <div class="offer-body">
      <div class="offer-eyebrow">
        <generic-badge [tone]="view().tone" appearance="solid" size="sm">
          {{ view().category }}
        </generic-badge>
        <span class="stock" [class.stock-empty]="!view().available">
          {{ view().stock }}
        </span>
      </div>

      <h3 [id]="'offer-title-' + view().offer.id">{{ view().offer.name }}</h3>

      <p class="effect">
        <span class="effect-label">Efecto</span>
        {{ view().effect }}
      </p>

      <footer class="offer-footer">
        <generic-coin-counter [count]="view().offer.coinPrice" size="md" />

        <div class="actions">
          <generic-button
            class="catalog-action detail-action"
            variant="ghost"
            size="sm"
            (click)="details.emit()"
          >
            Ver detalle
          </generic-button>
          <app-purchase-button
            class="catalog-action"
            [disabled]="!view().available"
            (purchase)="purchase.emit(view().offer)"
          />
        </div>
      </footer>
    </div>
  `,
  styleUrls: ['./offer-card-face.css', './offer-card-front.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardFrontComponent {
  readonly view = input.required<OfferCardView>();
  readonly purchase = output<MarketplaceOffer>();
  readonly details = output<void>();
}
