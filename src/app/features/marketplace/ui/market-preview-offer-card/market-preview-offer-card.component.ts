import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericItemIcon,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CatalogOfferView, lackWords } from '../catalog-offer/catalog-offer-view';

/**
 * Prototype of the offer card proposed to the UI kit: same look as GenericOfferCard, but the
 * price, an info line and the action are pinned to the bottom so every card in a row lines up,
 * in either view (card or list row), and an optional discount (old price struck through, new price, percentage, deadline).
 * Delete it once GenericOfferCard ships both changes (see the pending ui-kit issues).
 */
@Component({
  selector: 'app-market-preview-offer-card',
  imports: [GenericBadge, GenericButton, GenericIcon, GenericItemIcon, TPipe],
  template: `
    <article
      [class]="'tpi-card tpi-studs tpi-offer-card card tone-' + offer().tone"
      [class.is-deal]="discount()"
      [class.is-row]="view() === 'list'"
      [class.is-compact]="isCompact()"
    >
      <!-- The object leads the card; a discount is a label on its corner. -->
      <div class="tpi-offer-art art">
        <generic-item-icon [kind]="offer().kind" [size]="isCompact() ? 64 : 44" />
        @if (discount()) {
          <generic-badge class="art-deal" size="md" tone="danger">-{{ percent() }}%</generic-badge>
        }
      </div>
      <div class="tpi-offer-body">
        @if (isCompact()) {
          <span class="tpi-sr-only">{{ offer().typeLabel }}</span>
        } @else {
          <div class="tpi-offer-meta">
            <generic-badge size="md" appearance="soft" [tone]="offer().tone">
              {{ offer().typeLabel }}
            </generic-badge>
            @if (discount()) {
              <generic-badge size="md" tone="gold">
                {{ 'marketplace.preview.deal.label' | t }}
              </generic-badge>
            }
          </div>
        }
        <h3 class="tpi-offer-name" [title]="offer().name">{{ offer().name }}</h3>
        <p class="tpi-offer-effect" [title]="offer().effect">{{ offer().effect }}</p>

        <div class="bottom">
          <!-- With a discount: old price struck through, then the new price and how much it drops. -->
          <dl class="prices">
            @if (discount(); as deal) {
              <div>
                <dt class="tpi-sr-only">{{ 'marketplace.preview.deal.wasTerm' | t }}</dt>
                <dd>
                  <del class="was tpi-num">{{ deal.was }}</del>
                </dd>
              </div>
            }
            <div>
              <dt class="tpi-sr-only">{{ 'marketplace.shop.priceTerm' | t }}</dt>
              <dd class="tpi-offer-price">
                <generic-item-icon kind="coin" [size]="18" />
                <span class="tpi-num">{{ offer().price }}</span>
              </dd>
            </div>
          </dl>

          <!-- Always takes its line, so a card without it keeps the button where the others have it.
               The compact card says it in the action slot instead. -->
          @if (!isCompact()) {
            <p class="info lack">
              @if (lack() > 0) {
                {{ lackText().verb }}
                <b class="tpi-num">{{ lack() }}</b>
                {{ lackText().unit }}
              }
            </p>
          }

          <!-- Notes above price and action: a close deadline (or limited stock) and, in the compact
               card, the coins missing. Both can show at once. -->
          <div class="notes">
            @if (urgentDeal(); as deal) {
              <p class="info ends">
                <generic-icon name="clock" [size]="16" />
                {{ 'marketplace.preview.deal.endsIn' | t: { hours: deal.endsInHours } }}
              </p>
            } @else if (offer().stock.text) {
              <p class="info">{{ offer().stock.text }}</p>
            }
            @if (isCompact() && lack() > 0) {
              <p class="info lack-short">
                {{ lackText().verb }}
                <b class="tpi-num">{{ lack() }}</b>
                {{ lackText().unit }}
              </p>
            }
          </div>

          <div class="tpi-offer-cta">
            <generic-button
              variant="primary"
              [disabled]="lack() > 0"
              [ariaLabel]="'marketplace.preview.buyOffer' | t: { name: offer().name }"
              (click)="buy.emit()"
            >
              {{ 'marketplace.shop.buy' | t }}
            </generic-button>
          </div>
        </div>
      </div>
    </article>
  `,
  styleUrl: './market-preview-offer-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewOfferCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly offer = input.required<CatalogOfferView>();
  /** 'list' draws one row with fixed columns: text, price, info, coins missing, action. */
  readonly view = input<ViewMode>('cards');
  readonly discount = input<{ readonly was: number; readonly endsInHours: number }>();
  readonly lack = input(0);
  /**
   * Cards view only: one-line name and effect, stock beside the action, and "Te faltan N"
   * in place of a disabled buy button.
   */
  readonly compact = input(false);
  protected readonly isCompact = computed(() => this.compact() && this.view() === 'cards');
  readonly buy = output();

  protected readonly percent = computed(() => {
    const deal = this.discount();
    return deal ? Math.round((1 - this.offer().price / deal.was) * 100) : 0;
  });
  /** A deal deadline earns a line only when it is within a day. */
  protected readonly urgentDeal = computed(() => {
    const deal = this.discount();
    return deal && deal.endsInHours <= 24 ? deal : undefined;
  });
  protected readonly lackText = computed(() => {
    this.i18n.lang();
    return lackWords(this.i18n, this.lack());
  });
}
