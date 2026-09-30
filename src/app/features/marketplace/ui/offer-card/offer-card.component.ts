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
  LIFE: 'red',
};

@Component({
  selector: 'app-offer-card',
  standalone: true,
  host: {
    '[attr.data-tone]': 'cardTone()',
  },
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCoinCounter,
    GenericIcon,
    PurchaseButtonComponent,
  ],
  template: `
    <generic-card [tone]="cardTone()" padding="none" class="catalog-item-card">
      <article
        class="offer"
        [attr.data-tone]="cardTone()"
        [attr.aria-labelledby]="'offer-title-' + offer().id"
      >
        <div class="offer__art" aria-hidden="true">
          <span class="icon-frame">
            <generic-icon [name]="itemIcon()" [size]="42" />
          </span>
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

          <h3 [id]="'offer-title-' + offer().id">{{ offer().name }}</h3>

          <p class="effect">
            <span class="effect__label">Efecto</span>
            {{ effectSummary() }}
          </p>

          <footer class="offer__footer">
            <generic-coin-counter [count]="offer().coinPrice" size="md" />

            <div class="actions">
              <generic-button
                class="catalog-action detail-action"
                variant="ghost"
                size="sm"
                (click)="details.emit(offer())"
              >
                Ver detalle
              </generic-button>
              <app-purchase-button
                class="catalog-action"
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
      --offer-accent: #68b9df;
      --offer-card-bg: var(--bg-surface);
      --offer-card-alt: var(--bg-surface-alt);
      --offer-effect-text: var(--offer-accent);
      --offer-halo-strength: 22%;
      --offer-hover-strength: 18%;

      display: block;
      min-width: 0;
      transition:
        transform 200ms ease,
        filter 200ms ease;
    }

    :host([data-tone='magenta']) {
      --offer-accent: #b087e8;
    }

    :host([data-tone='gold']) {
      --offer-accent: #d6a938;
    }

    :host([data-tone='red']) {
      --offer-accent: #e26978;
    }

    :host-context(html[data-theme='light']) {
      --offer-card-bg: #fffefa;
      --offer-card-alt: #f7f6f3;
      --offer-effect-text: #303137;
      --offer-halo-strength: 13%;
      --offer-hover-strength: 11%;
    }

    :host-context(html[data-theme='light'])[data-tone='cyan'] {
      --offer-accent: #4c9fc8;
    }

    :host-context(html[data-theme='light'])[data-tone='magenta'] {
      --offer-accent: #8d68c2;
    }

    :host-context(html[data-theme='light'])[data-tone='gold'] {
      --offer-accent: #ae7d18;
    }

    :host-context(html[data-theme='light'])[data-tone='red'] {
      --offer-accent: #c7566a;
    }

    :host(:hover) {
      z-index: 1;
      filter: drop-shadow(
        0 0.65rem 0.9rem
          color-mix(in srgb, var(--offer-accent) var(--offer-hover-strength), transparent)
      );
      transform: translateY(-3px);
    }

    :host ::ng-deep generic-card > .card {
      height: 100%;
      background: var(--offer-card-bg);
      transition:
        border-color 200ms ease,
        box-shadow 200ms ease;
    }

    :host(:hover) ::ng-deep generic-card > .card {
      border-color: color-mix(in srgb, var(--offer-accent) 78%, white 8%);
      box-shadow: inset 0 0 1.2rem color-mix(in srgb, var(--offer-accent) 7%, transparent);
    }

    :host(:focus-within) {
      filter: drop-shadow(
        0 0 0.7rem color-mix(in srgb, var(--offer-accent) var(--offer-hover-strength), transparent)
      );
    }

    .offer {
      display: grid;
      grid-template-columns: minmax(4.5rem, 23%) minmax(0, 1fr);
      min-height: 18.5rem;
    }

    .offer__art {
      display: grid;
      place-items: center;
      border-right: 1px solid color-mix(in srgb, var(--offer-accent) 32%, transparent);
      background:
        radial-gradient(
          circle at center,
          color-mix(in srgb, var(--offer-accent) 24%, transparent),
          transparent 55%
        ),
        repeating-linear-gradient(
          135deg,
          color-mix(in srgb, var(--offer-accent) 11%, transparent) 0 2px,
          transparent 2px 9px
        ),
        linear-gradient(
          145deg,
          color-mix(in srgb, var(--offer-accent) 12%, var(--offer-card-alt)),
          var(--offer-card-alt)
        );
    }

    .icon-frame {
      display: grid;
      width: 3.75rem;
      height: 3.75rem;
      place-items: center;
      border: 1px solid color-mix(in srgb, var(--offer-accent) 55%, var(--border-subtle));
      border-radius: 4px;
      background: color-mix(in srgb, var(--offer-card-bg) 90%, transparent);
      box-shadow:
        0 0 0.35rem color-mix(in srgb, var(--offer-accent) 35%, transparent),
        0 0 1.15rem color-mix(in srgb, var(--offer-accent) var(--offer-halo-strength), transparent);
    }

    .offer__body {
      display: grid;
      grid-template-rows: auto auto minmax(4rem, auto) auto;
      gap: 0.75rem;
      min-width: 0;
      padding: 0.9rem;
    }

    .offer__eyebrow,
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .offer__eyebrow {
      justify-content: space-between;
      gap: 0.5rem;
      min-height: 1.75rem;
    }

    h3 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: 0.9rem;
      line-height: 1.35;
    }

    .effect {
      margin: 0;
      padding: 0.55rem 0.65rem;
      color: var(--offer-effect-text);
      border: 1px solid var(--border-subtle);
      border-left: 2px solid var(--offer-accent);
      background: color-mix(in srgb, var(--offer-accent) 10%, transparent);
      font-family: var(--font-arcade);
      font-size: 0.8rem;
      line-height: 1.35;
    }

    .effect__label {
      display: block;
      margin-bottom: 0.2rem;
      color: var(--offer-accent);
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }

    .stock {
      min-width: 0;
      color: var(--text-muted, #a7afc0);
      font-size: 0.75rem;
      text-align: right;
    }

    .stock--empty {
      color: #ff9a94;
    }

    .offer__footer {
      display: grid;
      gap: 0.65rem;
    }

    .actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .catalog-action {
      display: flex;
      min-width: 0;
    }

    :host ::ng-deep .catalog-action > .btn,
    :host ::ng-deep .catalog-action generic-button > .btn {
      width: 100%;
      min-height: 2rem;
      box-sizing: border-box;
      padding: 0.4rem 0.5rem;
      font-size: 0.7rem;
      line-height: 1;
      white-space: nowrap;
    }

    @media (max-width: 420px) {
      .offer {
        grid-template-columns: 4.25rem minmax(0, 1fr);
      }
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
