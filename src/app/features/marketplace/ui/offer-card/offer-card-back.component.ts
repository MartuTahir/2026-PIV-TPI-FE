import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCoinCounter, GenericIcon } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';
import { OfferCardView } from './offer-card-view';

@Component({
  selector: 'app-offer-card-back',
  imports: [GenericBadge, GenericButton, GenericCoinCounter, GenericIcon, PurchaseButtonComponent],
  template: `
    <header class="back-header">
      <span class="back-icon" aria-hidden="true">
        <generic-icon [name]="view().icon" [size]="52" />
      </span>
      <span class="back-identity">
        <generic-badge [tone]="view().tone" appearance="solid" size="sm">
          {{ view().category }}
        </generic-badge>
        <h3 [id]="'offer-back-title-' + view().offer.id">{{ view().offer.name }}</h3>
      </span>
    </header>

    <p class="back-description">
      {{ view().offer.description || 'Esta recompensa no tiene una descripción adicional.' }}
    </p>

    <p class="effect effect-back">
      <span class="effect-label">Efecto</span>
      {{ view().effect }}
    </p>

    <div class="back-meta">
      <span>
        <small>Precio</small>
        <generic-coin-counter [count]="view().offer.coinPrice" size="sm" />
      </span>
      <span>
        <small>Disponibilidad</small>
        <strong [class.stock-empty]="!view().available">{{ view().stock }}</strong>
      </span>
    </div>

    <footer class="actions back-actions">
      <generic-button
        class="catalog-action back-action"
        variant="ghost"
        size="sm"
        (click)="back.emit()"
      >
        Volver
      </generic-button>
      <app-purchase-button
        class="catalog-action"
        [disabled]="!view().available"
        (purchase)="purchase.emit(view().offer)"
      />
    </footer>
  `,
  styleUrls: ['./offer-card-face.css', './offer-card-back.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardBackComponent {
  readonly view = input.required<OfferCardView>();
  readonly purchase = output<MarketplaceOffer>();
  readonly back = output<void>();
}
