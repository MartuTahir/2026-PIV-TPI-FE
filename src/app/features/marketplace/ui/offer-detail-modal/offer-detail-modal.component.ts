import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { GenericModal } from '@2026-p4-fe/ui';

import { MarketplaceItemType, MarketplaceOffer } from '../../data-access/marketplace.models';

const ITEM_LABELS: Readonly<Record<MarketplaceItemType, string>> = {
  SHIELD: 'Escudo',
  BOOST_XP: 'Impulso de XP',
  BOOST_COINS: 'Impulso de monedas',
  LIFE: 'Vida',
};

@Component({
  selector: 'app-offer-detail-modal',
  standalone: true,
  imports: [GenericModal],
  template: `
    <generic-modal
      [(open)]="open"
      [title]="offer()?.name ?? 'Detalle de la oferta'"
      subtitle="Conocé el efecto antes de elegir"
      tone="gold"
      size="md"
    >
      @if (offer(); as currentOffer) {
        <div class="detail">
          <p>
            {{ currentOffer.description || 'Esta recompensa no tiene una descripción adicional.' }}
          </p>

          <dl>
            <div>
              <dt>Categoría</dt>
              <dd>{{ currentOffer.badgeLabel || itemTypeLabel(currentOffer.itemType) }}</dd>
            </div>
            <div>
              <dt>Precio</dt>
              <dd>{{ currentOffer.coinPrice }} monedas</dd>
            </div>
            <div>
              <dt>Disponibilidad</dt>
              <dd>{{ stockDetail(currentOffer) }}</dd>
            </div>
          </dl>

          <section class="detail__effect" aria-labelledby="offer-effect-title">
            <strong id="offer-effect-title">Efecto de la recompensa</strong>
            <p>{{ currentOffer.configuration?.effectSummary || 'Sin detalle adicional.' }}</p>
          </section>
        </div>
      }

      <!-- Re-project the host's [footer] content into GenericModal's own footer slot. -->
      <ng-content select="[footer]" ngProjectAs="[footer]" />
    </generic-modal>
  `,
  styles: `
    .detail {
      display: grid;
      gap: 1rem;
      color: var(--text-muted, #b5b9c7);
    }

    .detail > p,
    .detail__effect p {
      margin: 0;
      line-height: 1.55;
    }

    dl {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
      margin: 0;
    }

    dl div {
      padding: 0.8rem;
      border: 1px solid rgb(255 255 255 / 10%);
      background: rgb(255 255 255 / 3%);
    }

    dt {
      color: #9da3b4;
      font-size: 0.7rem;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    dd {
      margin: 0.35rem 0 0;
      color: #f3ead1;
    }

    .detail__effect {
      padding: 1rem;
      color: #ffe8a3;
      border: 1px dashed rgb(255 214 90 / 45%);
      background: rgb(244 174 45 / 10%);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailModalComponent {
  readonly offer = input<MarketplaceOffer | null>(null);
  readonly open = model(false);

  protected itemTypeLabel(itemType: MarketplaceItemType): string {
    return ITEM_LABELS[itemType];
  }

  protected stockDetail(offer: MarketplaceOffer): string {
    return offer.limitedStock ? `${offer.availableStock ?? 0} unidades` : 'Sin límite de stock';
  }
}
