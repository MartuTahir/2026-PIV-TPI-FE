import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCoinCounter, GenericIcon } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { publicationStatusView } from '../../data-access/offer-publication';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';
import { OfferCardAdministration, OfferCardRole, OfferCardView } from './offer-card-view';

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
        @if (publicationStatus(); as status) {
          <generic-badge
            class="administrative-status"
            [tone]="status.tone"
            appearance="outline"
            size="sm"
          >
            {{ status.label }}
          </generic-badge>
        }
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
          @if (role() === 'professor') {
            <generic-button
              class="catalog-action edit-action"
              variant="cyan"
              size="sm"
              [disabled]="courseClosed()"
              (click)="edit.emit()"
            >
              Editar oferta
            </generic-button>
          } @else {
            <app-purchase-button
              class="catalog-action"
              [disabled]="!view().available || courseClosed()"
              [label]="courseClosed() ? 'Curso cerrado' : 'Comprar'"
              (purchase)="purchase.emit(view().offer)"
            />
          }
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
  readonly role = input<OfferCardRole>('student');
  readonly administration = input<OfferCardAdministration>();
  /** True when Courses archived the course: purchases and edition are disabled. */
  readonly courseClosed = input(false);
  readonly edit = output<void>();
  readonly details = output<void>();

  protected readonly publicationStatus = computed(() => {
    const admin = this.administration();
    return admin ? publicationStatusView(admin) : undefined;
  });
}
