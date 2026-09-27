import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericCard } from '@2026-p4-fe/ui';

import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';

const ITEM_GLYPHS: Readonly<Record<MarketplaceOffer['itemType'], string>> = {
  SHIELD: '◈',
  BOOST_XP: '✦',
  BOOST_COINS: '◆',
  LIFE: '♥',
};

const ITEM_LABELS: Readonly<Record<MarketplaceOffer['itemType'], string>> = {
  SHIELD: 'Escudo',
  BOOST_XP: 'Impulso de XP',
  BOOST_COINS: 'Impulso de monedas',
  LIFE: 'Vida',
};

@Component({
  selector: 'app-offer-card',
  standalone: true,
  imports: [GenericBadge, GenericCard, PurchaseButtonComponent],
  template: `
    <generic-card tone="gold" padding="none">
      <article class="offer" [attr.aria-labelledby]="'offer-title-' + offer().id">
        <div class="offer__art" aria-hidden="true">
          <span>{{ iconGlyph() }}</span>
        </div>

        <div class="offer__body">
          <div class="offer__eyebrow">
            <generic-badge tone="gold" size="sm">{{ categoryLabel() }}</generic-badge>
            <span class="stock" [class.stock--empty]="!isAvailable()">
              {{ stockLabel() }}
            </span>
          </div>

          <div>
            <h3 [id]="'offer-title-' + offer().id">{{ offer().name }}</h3>
            <p class="description">
              {{ offer().description || 'Una recompensa especial para tu progreso en el curso.' }}
            </p>
          </div>

          <p class="effect">
            <span class="effect__label">Efecto</span>
            {{ effectSummary() }}
          </p>

          <footer class="offer__footer">
            <strong class="price" [attr.aria-label]="offer().coinPrice + ' monedas'">
              <span aria-hidden="true">◆</span>
              {{ offer().coinPrice }}
            </strong>

            <div class="actions">
              <button type="button" class="detail-link" (click)="details.emit(offer())">
                Ver detalle
              </button>
              <app-purchase-button
                [disabled]="!isAvailable()"
                (purchase)="purchase.emit(offer())"
              />
            </div>
          </footer>
        </div>
      </article>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .offer {
      display: grid;
      grid-template-columns: 7.5rem minmax(0, 1fr);
      min-height: 17rem;
    }

    .offer__art {
      display: grid;
      place-items: center;
      color: #ffe58a;
      border-right: 1px solid rgb(255 214 90 / 25%);
      background:
        radial-gradient(circle at 50% 35%, rgb(255 215 90 / 24%), transparent 42%),
        repeating-linear-gradient(135deg, rgb(255 255 255 / 3%) 0 2px, transparent 2px 9px),
        #171322;
    }

    .offer__art span {
      font-size: 3.5rem;
      filter: drop-shadow(0 0 1rem rgb(255 201 67 / 40%));
    }

    .offer__body {
      display: grid;
      align-content: start;
      gap: 1rem;
      padding: 1.25rem;
    }

    .offer__eyebrow,
    .offer__footer,
    .actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .offer__eyebrow,
    .offer__footer {
      justify-content: space-between;
    }

    h3 {
      margin: 0;
      color: var(--text-primary, #f8fafc);
      font-family: var(--font-retro);
      font-size: 1.25rem;
    }

    .description {
      min-height: 2.8rem;
      margin: 0.45rem 0 0;
      color: var(--text-muted, #a7afc0);
      line-height: 1.45;
    }

    .effect {
      margin: 0;
      padding: 0.75rem;
      color: #d9d5e5;
      border-left: 3px solid #ffd65d;
      background: rgb(255 214 93 / 7%);
      line-height: 1.4;
    }

    .effect__label {
      display: block;
      margin-bottom: 0.2rem;
      color: #ffd65d;
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }

    .stock {
      color: var(--text-muted, #a7afc0);
      font-size: 0.75rem;
    }

    .stock--empty {
      color: #ff9a94;
    }

    .price {
      color: #ffd75e;
      font-size: 1.2rem;
    }

    .detail-link {
      padding: 0.4rem;
      color: #c9d3ff;
      background: none;
      border: 0;
      cursor: pointer;
      font: inherit;
      text-decoration: underline;
      text-underline-offset: 0.2rem;
    }

    .detail-link:focus-visible {
      outline: 2px solid #ffd65d;
      outline-offset: 2px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardComponent {
  readonly offer = input.required<MarketplaceOffer>();
  readonly details = output<MarketplaceOffer>();
  readonly purchase = output<MarketplaceOffer>();

  protected readonly isAvailable = computed(() => isMarketplaceOfferAvailable(this.offer()));
  protected readonly iconGlyph = computed(() => ITEM_GLYPHS[this.offer().itemType]);
  protected readonly categoryLabel = computed(
    () => this.offer().badgeLabel || ITEM_LABELS[this.offer().itemType],
  );
  protected readonly effectSummary = computed(
    () => this.offer().configuration?.effectSummary || 'Consultá el detalle de esta recompensa.',
  );
  protected readonly stockLabel = computed(() => {
    if (!this.isAvailable()) {
      return 'Agotado';
    }
    if (!this.offer().limitedStock) {
      return 'Stock ilimitado';
    }
    return `${this.offer().availableStock ?? 0} disponibles`;
  });
}
