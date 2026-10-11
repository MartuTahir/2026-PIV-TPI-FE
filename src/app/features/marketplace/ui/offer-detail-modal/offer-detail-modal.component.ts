import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { GenericBadge, GenericItemIcon, GenericModal } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { describePrice } from '../../data-access/offer-effect.text';
import { lackWords } from '../catalog-offer/catalog-offer-view';
import { ShopOffer, toShopOffer } from '../catalog-offer/shop-offer-view';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/**
 * Purchase confirmation modal of the student shop: what is being bought, what it
 * costs and what is left. Purely presentational: the purchase itself lives in the
 * projected `[footer]` content.
 */
@Component({
  selector: 'app-offer-detail-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericBadge, GenericItemIcon, GenericModal],
  template: `
    <generic-modal [(open)]="open" title="Confirmar compra" size="md">
      @if (shop(); as current) {
        <div class="detail">
          <div class="item" [class]="'tone-' + current.view.tone">
            <div class="art">
              <generic-item-icon
                [kind]="current.view.kind"
                [tier]="current.view.tier"
                [size]="44"
              />
            </div>
            <div class="item-text">
              <generic-badge size="sm" appearance="soft" [tone]="current.view.tone">
                {{ current.view.typeLabel }}
              </generic-badge>
              <h3 class="tpi-offer-name">{{ current.offer.name }}</h3>
              <p>
                {{
                  current.offer.description || 'Esta recompensa no tiene una descripción adicional.'
                }}
              </p>
            </div>
          </div>

          <dl class="facts">
            <div>
              <dt>Efecto</dt>
              <dd>{{ current.view.effect || 'Sin detalle adicional.' }}</dd>
            </div>
            <div>
              <dt>Disponibles</dt>
              <dd>
                @if (!current.offer.limitedStock) {
                  Sin límite
                } @else if (
                  current.offer.totalStock !== null && current.offer.totalStock !== undefined
                ) {
                  <b>{{ current.offer.availableStock ?? 0 }}</b>
                  de
                  <b>{{ current.offer.totalStock }}</b>
                } @else {
                  <b>{{ current.offer.availableStock ?? 0 }}</b>
                }
              </dd>
            </div>
            @if (current.view.validity; as expiry) {
              <div>
                <dt>Vigencia</dt>
                <dd>{{ expiry }}</dd>
              </div>
            }
          </dl>

          @if (money(); as money) {
            <dl class="balance">
              <dt>Tu saldo</dt>
              <dd>{{ money.balance }}</dd>
              <dt>Precio</dt>
              <dd class="neg">
                <span class="visually-hidden">menos</span>
                <span aria-hidden="true">−</span>
                {{ money.price }}
              </dd>
              <dt>{{ money.short ? money.words.verb : 'Te quedan' }}</dt>
              <dd [class.neg]="money.short">{{ money.rest }}</dd>
            </dl>
          }
        </div>
      }

      <!-- Re-project the host's [footer] content into GenericModal's own footer slot. -->
      <ng-content select="[footer]" ngProjectAs="[footer]" />
    </generic-modal>
  `,
  styles: `
    .detail {
      display: grid;
      gap: 1.25rem;
      color: var(--text-muted);
      font-size: var(--fs-body);
    }

    .item {
      --offer: var(--accent-primary-fill);
      display: grid;
      grid-template-columns: 4.5rem minmax(0, 1fr);
      gap: 1rem;
      align-items: center;
    }

    .item.tone-secondary {
      --offer: var(--accent-secondary-fill);
    }

    .item.tone-gold {
      --offer: var(--accent-gold-fill);
    }

    .item.tone-danger {
      --offer: var(--accent-danger-fill);
    }

    .art {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 4.5rem;
      background: color-mix(in srgb, var(--offer) 14%, var(--bg-surface-alt));
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
    }

    .item-text h3 {
      margin: 0.4rem 0 0.25rem;
      color: var(--text-primary);
    }

    .item-text p {
      margin: 0;
      font-size: var(--fs-small);
      line-height: 1.5;
    }

    .facts {
      display: grid;
      gap: 0.6rem;
      margin: 0;
    }

    .facts div {
      display: grid;
      grid-template-columns: 7rem minmax(0, 1fr);
      gap: 0.75rem;
    }

    .facts dd {
      margin: 0;
      color: var(--text-primary);
    }

    .balance {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.4rem 1rem;
      padding: 0.9rem 1rem;
      background: var(--bg-surface-alt);
      border-radius: var(--radius-control);
    }

    .balance > dd {
      margin: 0;
      color: var(--text-primary);
      text-align: right;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    .balance > :nth-child(n + 5) {
      padding-top: 0.5rem;
      border-top: 1px solid var(--border-subtle);
    }

    /* Beats the even-child text colour above: the remaining balance is gold, as in the mock. */
    .balance > dd:last-child:not(.neg) {
      font-weight: 700;
      color: var(--accent-gold);
    }

    .balance > .neg {
      color: var(--urgent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailModalComponent {
  readonly offer = input<MarketplaceOffer | null>(null);

  /** Coins of the student in the course; `null` or `undefined` when unknown (the balance block hides). */
  readonly balance = input<number | null | undefined>(null);

  readonly open = model(false);

  protected readonly shop = computed<ShopOffer | null>(() => {
    const offer = this.offer();
    return offer ? toShopOffer(offer, null) : null;
  });

  protected readonly money = computed(() => {
    const offer = this.offer();
    const balance = this.balance();
    if (!offer || typeof balance !== 'number') {
      return null;
    }
    const left = balance - offer.coinPrice;
    return {
      balance: describePrice(balance),
      price: describePrice(offer.coinPrice),
      rest: describePrice(Math.abs(left)),
      short: left < 0,
      words: lackWords(Math.abs(left)),
    };
  });
}
