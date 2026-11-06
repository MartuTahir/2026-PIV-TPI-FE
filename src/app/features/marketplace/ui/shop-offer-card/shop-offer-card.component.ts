import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { CatalogOfferView, lackWords } from '../catalog-offer/catalog-offer-view';
import { ItemIcon3dComponent, MARKET_ART_3D } from '../item-icon-3d/item-icon-3d.component';

/**
 * Offer of the student's shop. The compact card (cards view) is a dense tile: a wide art column,
 * two-line name, two-line effect, optional notes (discount, limited stock, coins missing),
 * then a price above the expiry and buy action. The cards keep enough width for long
 * amounts without changing their typography. The `list` view draws one row with fixed columns.
 * Presentational: the purchase itself is the page's.
 */
@Component({
  selector: 'app-shop-offer-card',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    ItemIcon3dComponent,
    TPipe,
  ],
  template: `
    <article
      [class]="'tpi-card tpi-studs tpi-offer-card card tone-' + offer().tone"
      [class.is-deal]="discount()"
      [class.is-row]="view() === 'list'"
      [class.is-compact]="isCompact()"
    >
      <!-- Full-height category art: the turning 3D item, like the professor's catalog. -->
      <div class="tpi-offer-art art">
        @if (art3d) {
          <app-item-icon-3d
            [kind]="offer().kind"
            [tier]="offer().tier"
            [variant]="offer().variant"
            [size]="view() === 'list' ? 40 : isCompact() ? 48 : 44"
          />
        } @else {
          <generic-item-icon
            [kind]="offer().kind"
            [tier]="offer().tier"
            [variant]="offer().variant"
            [size]="view() === 'list' ? 40 : isCompact() ? 48 : 44"
          />
        }
        @if (discount() && view() !== 'list') {
          <generic-badge class="art-deal" size="md" tone="danger">-{{ percent() }}%</generic-badge>
        }
      </div>
      <div class="tpi-offer-body">
        @if (isCompact()) {
          <generic-badge class="type" size="sm" appearance="soft" [tone]="offer().tone">
            {{ offer().typeLabel }}
          </generic-badge>
        } @else {
          <div class="tpi-offer-meta">
            <generic-badge
              [size]="view() === 'list' ? 'sm' : 'md'"
              appearance="soft"
              [tone]="offer().tone"
            >
              {{ offer().typeLabel }}
            </generic-badge>
            @if (discount() && view() !== 'list') {
              <generic-badge size="md" tone="gold">
                {{ 'marketplace.shop.dealLabel' | t }}
              </generic-badge>
            }
          </div>
        }
        <!-- An offer that can be bought opens the purchase straight away from its name, and the whole
             card answers the click (the button stretches over it). Otherwise the name leads to the
             offer's detail page, which says why it cannot be bought. -->
        <h3 class="tpi-offer-name" [title]="offer().name">
          @if (canBuy()) {
            <button
              type="button"
              class="open-buy"
              genericButton
              variant="link"
              [attr.aria-label]="buyLabel()"
              (click)="onBuy()"
            >
              {{ offer().name }}
            </button>
          } @else if (detailLink(); as link) {
            <a genericButton variant="link" [routerLink]="link">
              {{ offer().name }}
            </a>
          } @else {
            {{ offer().name }}
          }
        </h3>
        <p class="tpi-offer-effect" [title]="offer().effect">{{ offer().effect }}</p>

        @if (
          isCompact() &&
          (discount() ||
            maxLivesReached() ||
            livesRoom() !== null ||
            offer().stock.text ||
            urgentDeal() ||
            missing() > 0)
        ) {
          <div class="card-notes">
            @if (discount()) {
              <generic-badge class="card-deal" size="sm" tone="danger">
                -{{ percent() }}%
              </generic-badge>
            }
            @if (maxLivesReached()) {
              <p class="info">{{ 'marketplace.shop.maxLivesReached' | t }}</p>
            } @else if (livesRoom(); as count) {
              <p class="info">
                {{
                  (count === 1
                    ? 'marketplace.shop.livesRoomNoticeOne'
                    : 'marketplace.shop.livesRoomNoticeMany'
                  ) | t: { count }
                }}
              </p>
            } @else if (offer().stock.text) {
              <p class="info">{{ offer().stock.text }}</p>
            }
            @if (urgentDeal(); as deal) {
              <p class="info ends">
                <generic-icon name="clock" [size]="16" />
                {{ 'marketplace.shop.dealEndsIn' | t: { hours: deal.endsInHours } }}
              </p>
            }
            @if (missing() > 0) {
              <p class="info lack-short">
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                {{ lackText().verb }}
                <b class="tpi-num">{{ missingText() }}</b>
                {{ lackText().unit }}
              </p>
            }
          </div>
        }
        @if (view() === 'list' && (!blocked() || offer().stock.text || urgentDeal())) {
          <div class="row-status">
            @if (!blocked() && discount()) {
              <generic-badge size="sm" tone="success">
                {{ 'marketplace.shop.discountPercent' | t: { percent: percent() } }}
              </generic-badge>
            } @else if (!blocked() && missing() === 0) {
              <generic-badge size="sm" tone="success">
                {{ 'marketplace.shop.available' | t }}
              </generic-badge>
            }
            @if (maxLivesReached()) {
              <p class="info">{{ 'marketplace.shop.maxLivesReached' | t }}</p>
            } @else if (livesRoom(); as count) {
              <p class="info">
                {{
                  (count === 1
                    ? 'marketplace.shop.livesRoomNoticeOne'
                    : 'marketplace.shop.livesRoomNoticeMany'
                  ) | t: { count }
                }}
              </p>
            } @else if (offer().stock.text) {
              <p class="info">{{ offer().stock.text }}</p>
            }
            @if (urgentDeal(); as deal) {
              <p class="info row-deadline">
                <generic-icon name="clock" [size]="16" />
                {{ 'marketplace.shop.dealEndsIn' | t: { hours: deal.endsInHours } }}
              </p>
            }
            @if (missing() > 0) {
              <generic-badge class="row-lack" size="sm" appearance="soft" tone="danger">
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                {{ lackText().verb }} {{ missingText() }} {{ lackText().unit }}
              </generic-badge>
            }
          </div>
        }
        <div class="bottom">
          <!-- With a discount: old price struck through, then the new price. -->
          <dl class="prices">
            @if (discount(); as deal) {
              <div>
                <dt class="tpi-sr-only">{{ 'marketplace.shop.dealWasTerm' | t }}</dt>
                <dd>
                  <del class="was tpi-num">
                    <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                    {{ wasText() }}
                  </del>
                </dd>
              </div>
            }
            <div>
              <dt class="tpi-sr-only">{{ 'marketplace.shop.priceTerm' | t }}</dt>
              <dd class="tpi-offer-price">
                <generic-item-icon kind="coin" [size]="18" />
                <span class="tpi-num">{{ priceText() }}</span>
              </dd>
            </div>
          </dl>

          <!-- Always takes its line, so a card without it keeps the button where the others have it.
               The compact card says it in the notes instead. -->
          @if (!isCompact() && view() !== 'list') {
            <p class="info lack">
              @if (missing() > 0) {
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                {{ lackText().verb }}
                <b class="tpi-num">{{ missingText() }}</b>
                {{ lackText().unit }}
              }
            </p>
          }

          @if ((isCompact() || view() === 'list') && offer().publicationExpiry) {
            <p class="info expiry">
              <generic-icon name="calendar" [size]="16" />
              {{ offer().publicationExpiry }}
            </p>
          }
          @if (!isCompact() && view() !== 'list') {
            <!-- Notes above price and action: a close deadline, else limited stock (unlimited has no
               text), else the publication expiry; plus, in the compact card, the coins missing. -->
            <div class="notes">
              @if (maxLivesReached()) {
                <p class="info">{{ 'marketplace.shop.maxLivesReached' | t }}</p>
              } @else if (livesRoom(); as count) {
                <p class="info">
                  {{
                    (count === 1
                      ? 'marketplace.shop.livesRoomNoticeOne'
                      : 'marketplace.shop.livesRoomNoticeMany'
                    ) | t: { count }
                  }}
                </p>
              } @else if (urgentDeal(); as deal) {
                <p class="info ends">
                  <generic-icon name="clock" [size]="16" />
                  {{ 'marketplace.shop.dealEndsIn' | t: { hours: deal.endsInHours } }}
                </p>
              } @else if (offer().stock.text && !soldOut()) {
                <p class="info">{{ offer().stock.text }}</p>
              } @else if (offer().publicationExpiry) {
                <p class="info">{{ offer().publicationExpiry }}</p>
              }
              @if (isCompact() && missing() > 0) {
                <p class="info lack-short">
                  <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                  {{ lackText().verb }}
                  <b class="tpi-num">{{ missingText() }}</b>
                  {{ lackText().unit }}
                </p>
              }
            </div>
          }
          <div class="tpi-offer-cta">
            <generic-button
              variant="primary"
              [disabled]="!!blocked() || missing() > 0"
              [ariaLabel]="buyLabel()"
              (click)="onBuy()"
            >
              {{ (blocked() ? 'marketplace.shop.' + blocked() : 'marketplace.shop.buy') | t }}
            </generic-button>
          </div>
        </div>
      </div>
    </article>
  `,
  styleUrl: './shop-offer-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopOfferCardComponent {
  private readonly i18n = inject(I18nPort);
  /** Whether the art is the turning 3D item or the kit's sprite (see item-icon-3d.component.ts). */
  protected readonly art3d = MARKET_ART_3D;
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly offer = input.required<CatalogOfferView>();
  /** 'list' draws one row with fixed columns: text, price, info, coins missing, action. */
  readonly view = input<ViewMode>('cards');
  /**
   * Cards view only: one-line name and effect, the notes line above the price, and the coins
   * missing beside it instead of in their own row.
   */
  readonly compact = input(false);
  /**
   * Old price and hours left of a deal. The UI is ready for it, but the backend carries no
   * discount yet, so the real shop never passes it.
   */
  readonly discount = input<{ readonly was: number; readonly endsInHours: number }>();
  /** Coins the student still needs; 0 when the offer is affordable or the balance is unknown. */
  readonly lack = input(0);
  /** Nothing is left to buy. */
  readonly soldOut = input(false);
  /** In stock but not on sale. */
  readonly unavailable = input(false);
  /** The course is archived, so nothing can be bought. */
  readonly courseClosed = input(false);

  /** Student already reached maximum lives in this course (for LIFE offers). */
  readonly maxLivesReached = input(false);
  /**
   * Lives left to the maximum when this LIFE offer grants more: Mercado rejects that purchase,
   * so the offer is blocked too.
   */
  readonly livesRoom = input<number | null>(null);
  /** Route of the offer's detail page; without it the name is plain text. */
  readonly detailLink = input<readonly (string | number)[] | null>(null);
  readonly buy = output();

  protected readonly isCompact = computed(() => this.compact() && this.view() === 'cards');
  /** Why the offer cannot be bought, named by its `marketplace.shop` label key. */
  protected readonly blocked = computed(() => {
    if (this.courseClosed()) return 'courseClosed';
    if (this.soldOut()) return 'soldOut';
    if (this.maxLivesReached()) return 'maxLivesBlocked';
    if (this.livesRoom() !== null) return 'livesExceedBlocked';
    return this.unavailable() ? 'notAvailable' : null;
  });
  /** Coins missing only count while the offer could be bought. */
  protected readonly missing = computed(() => (this.blocked() ? 0 : this.lack()));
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
    return lackWords(this.i18n, this.missing());
  });
  /** Amounts grouped by thousands in the active language ("2.000.000"), like the header's balance. */

  protected readonly priceText = computed(() => this.regionalFormat.number(this.offer().price));
  protected readonly wasText = computed(() => {
    const deal = this.discount();
    return deal ? this.regionalFormat.number(deal.was) : '';
  });
  protected readonly missingText = computed(() => this.regionalFormat.number(this.missing()));
  /**
   * Names the buy button after its offer and, while disabled for lack of coins, says why: the
   * kit button takes no `aria-describedby`, so the reason goes in its name.
   */
  protected readonly buyLabel = computed(() => {
    this.i18n.lang();
    if (this.blocked()) return undefined;
    const name = this.offer().name;
    const { verb, unit } = this.lackText();
    return this.missing() > 0
      ? this.i18n.t('marketplace.shop.buyAriaLack', {
          name,
          verb: verb.toLowerCase(),
          n: this.regionalFormat.number(this.missing()),
          unit,
        })
      : this.i18n.t('marketplace.shop.buyAria', { name });
  });

  /** Whether the purchase can open now: on sale, and the coins reach. */
  protected readonly canBuy = computed(() => !this.blocked() && this.missing() === 0);

  protected onBuy(): void {
    if (!this.canBuy()) return;
    this.buy.emit();
  }
}
