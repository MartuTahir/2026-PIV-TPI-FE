import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
  GenericIconName,
} from '@2026-p4-fe/ui';

import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';

const ITEM_ICONS: Readonly<Record<MarketplaceOffer['itemType'], GenericIconName>> = {
  SHIELD: 'lock',
  BOOST_XP: 'star',
  BOOST_COINS: 'coin',
  LIFE: 'heart',
};

const ITEM_TONES: Readonly<Record<MarketplaceOffer['itemType'], ArcadeTone>> = {
  SHIELD: 'cyan',
  BOOST_XP: 'magenta',
  BOOST_COINS: 'gold',
  LIFE: 'green',
};

@Component({
  selector: 'app-offer-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCoinCounter,
    GenericIcon,
    PurchaseButtonComponent,
  ],
  template: `
    <generic-card [tone]="cardTone()" padding="md" class="catalog-item-card">
      <article class="offer" [attr.aria-labelledby]="'offer-title-' + offer().id">
        <div class="offer__art" aria-hidden="true">
          <generic-icon [name]="itemIcon()" [size]="24" />
        </div>

        <div class="offer__body">
          <div class="offer__eyebrow">
            <generic-badge [tone]="cardTone()" appearance="solid" size="sm">
              {{ categoryLabel() }}
            </generic-badge>
            <span class="stock" [class.stock--empty]="!isAvailable()">
              {{ stockLabel() }}
            </span>
          </div>

          <div>
            <h3 [id]="'offer-title-' + offer().id">{{ offer().name }}</h3>
            <p class="description">
              {{ offer().description ?? 'Una recompensa especial para tu progreso en el curso.' }}
            </p>
          </div>

          <p class="effect">
            <span class="effect__label">Efecto</span>
            {{ effectSummary() }}
          </p>

          <footer class="offer__footer">
            <generic-coin-counter [count]="offer().coinPrice" size="sm" />

            <div class="actions">
              <generic-button
                class="detail-action"
                variant="ghost"
                size="sm"
                (click)="details.emit(offer())"
              >
                Ver detalle
              </generic-button>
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
      display: flex;
      min-height: 20rem;
      flex-direction: column;
      gap: 0.85rem;
    }

    .offer__art {
      display: flex;
      width: 2.75rem;
      height: 2.75rem;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      background: var(--bg-surface-alt);
    }

    .offer__body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 1rem;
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
      color: var(--text-primary);
      font-size: 1.05rem;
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
      color: var(--accent-secondary);
      border: 1px solid var(--border-subtle);
      background: color-mix(in srgb, var(--accent-secondary) 10%, transparent);
      line-height: 1.4;
    }

    .effect__label {
      display: block;
      margin-bottom: 0.2rem;
      color: var(--accent-secondary);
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardComponent {
  readonly offer = input.required<MarketplaceOffer>();
  readonly details = output<MarketplaceOffer>();
  readonly purchase = output<MarketplaceOffer>();

  protected readonly isAvailable = computed(() => isMarketplaceOfferAvailable(this.offer()));
  protected readonly itemIcon = computed(() => ITEM_ICONS[this.offer().itemType]);
  protected readonly cardTone = computed(() => ITEM_TONES[this.offer().itemType]);
  protected readonly categoryLabel = computed(
    () => this.offer().badgeLabel ?? describeItemType(this.offer().itemType),
  );
  protected readonly effectSummary = computed(
    () => this.offer().configuration?.effectSummary ?? 'Consultá el detalle de esta recompensa.',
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
