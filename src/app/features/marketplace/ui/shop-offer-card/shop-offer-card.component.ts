import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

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
import { MarketItemCardComponent } from '../market-item-card/market-item-card.component';

/**
 * Offer of the student's shop. The cards view feeds the marketplace item card: a compact icon
 * module with the category chip, a name of up to two lines, a two-line effect, optional notes (limited
 * stock, lives, deadline, coins missing), then a footer with the price (and expiry) beside the buy
 * action. The cards keep enough width for long amounts. The `list` view draws one row with fixed
 * columns. Presentational: the purchase itself is the page's.
 */
@Component({
  selector: 'app-shop-offer-card',
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    MarketItemCardComponent,
    TPipe,
  ],
  template: `
    <!-- With a discount: old price struck through, then the new price. -->
    <ng-template #prices>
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
    </ng-template>

    <ng-template #buyButton>
      <generic-button
        variant="primary"
        [disabled]="!!blocked() || missing() > 0"
        [ariaLabel]="buyLabel()"
        (click)="onBuy()"
      >
        {{ (blocked() ? 'marketplace.shop.' + blocked() : 'marketplace.shop.buy') | t }}
      </generic-button>
    </ng-template>

    <!-- The lives notice, which replaces the stock line when the lives cap applies. -->
    <ng-template #livesNotice>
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
      }
    </ng-template>

    <ng-template #deadline>
      @if (urgentDeal(); as deal) {
        <p class="info ends">
          <generic-icon name="clock" [size]="16" />
          {{ 'marketplace.shop.dealEndsIn' | t: { hours: deal.endsInHours } }}
        </p>
      }
    </ng-template>

    <!-- The name is plain text whether or not the offer can be bought, so every card reads the same.
         A buyable offer opens its purchase from the transparent overlay button below, which covers
         the whole card (in the cards view it is projected into the shell's first slot, so keyboard order
         is overlay, then the buy button); the buy button stays above it. -->
    <ng-template #nameContent>{{ offer().name }}</ng-template>

    @if (view() === 'list') {
      <article
        [class]="'tpi-card tpi-studs tpi-offer-card card is-row tone-' + offer().tone"
        [class.is-deal]="discount()"
      >
        @if (canBuy()) {
          <button
            type="button"
            class="open-buy"
            genericButton
            variant="link"
            [attr.aria-label]="buyLabel()"
            [attr.title]="offer().name"
            (click)="onBuy()"
          ></button>
        }
        <!-- Full-height category art keeps the original pixel sprite. -->
        <div class="tpi-offer-art art">
          <generic-item-icon
            [kind]="offer().kind"
            [tier]="offer().tier"
            [variant]="offer().variant"
            [size]="40"
          />
        </div>
        <div class="tpi-offer-body">
          <div class="tpi-offer-meta">
            <generic-badge size="sm" appearance="soft" [tone]="offer().tone">
              {{ offer().typeLabel }}
            </generic-badge>
          </div>
          <h3 class="tpi-offer-name" [title]="offer().name">
            <ng-container [ngTemplateOutlet]="nameContent" />
          </h3>
          <p class="tpi-offer-effect" [title]="offer().effect">{{ offer().effect }}</p>

          @if (!blocked() || offer().stock.text || urgentDeal()) {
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
              <ng-container [ngTemplateOutlet]="livesNotice" />
              @if (offer().stock.text) {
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
            <ng-container [ngTemplateOutlet]="prices" />
            @if (offer().publicationExpiry) {
              <p class="info expiry">
                <generic-icon name="calendar" [size]="16" />
                {{ offer().publicationExpiry }}
              </p>
            }
            <div class="tpi-offer-cta"><ng-container [ngTemplateOutlet]="buyButton" /></div>
          </div>
        </div>
      </article>
    } @else {
      <app-market-item-card
        [class.is-buyable]="canBuy()"
        [interactive]="canBuy()"
        [name]="offer().name"
        [typeLabel]="offer().typeLabel"
        [tone]="offer().tone"
        [kind]="offer().kind"
        [tier]="offer().tier"
        [variant]="offer().variant"
        [effect]="offer().effect"
        [density]="isCompact() ? 'compact' : 'full'"
      >
        @if (canBuy()) {
          <button
            type="button"
            class="open-buy"
            overlay
            genericButton
            variant="link"
            [attr.aria-label]="buyLabel()"
            [attr.title]="offer().name"
            (click)="onBuy()"
          ></button>
        }
        @if (discount()) {
          <generic-badge badges class="card-deal" size="sm" tone="danger">
            -{{ percent() }}%
          </generic-badge>
        }
        @if (discount() && !isCompact()) {
          <generic-badge badges size="sm" tone="gold">
            {{ 'marketplace.shop.dealLabel' | t }}
          </generic-badge>
        }

        <span heading><ng-container [ngTemplateOutlet]="nameContent" /></span>

        @if (hasNotes()) {
          <div notes class="card-notes">
            <ng-container [ngTemplateOutlet]="livesNotice" />
            @if (isCompact()) {
              @if (offer().stock.text) {
                <p class="info">{{ offer().stock.text }}</p>
              }
              <ng-container [ngTemplateOutlet]="deadline" />
            } @else if (!maxLivesReached() && livesRoom() === null) {
              @if (urgentDeal()) {
                <ng-container [ngTemplateOutlet]="deadline" />
              } @else if (offer().stock.text && !soldOut()) {
                <p class="info">{{ offer().stock.text }}</p>
              } @else if (offer().publicationExpiry) {
                <p class="info">{{ offer().publicationExpiry }}</p>
              }
            }
            @if (missing() > 0) {
              <p class="info lack lack-short">
                <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                {{ lackText().verb }}
                <b class="tpi-num">{{ missingText() }}</b>
                {{ lackText().unit }}
              </p>
            }
          </div>
        }

        <div facts class="facts">
          <ng-container [ngTemplateOutlet]="prices" />
          @if (isCompact() && offer().publicationExpiry) {
            <p class="info expiry">
              <generic-icon name="calendar" [size]="16" />
              {{ offer().publicationExpiry }}
            </p>
          }
        </div>
        <div actions class="cta"><ng-container [ngTemplateOutlet]="buyButton" /></div>
      </app-market-item-card>
    }
  `,
  styleUrl: './shop-offer-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopOfferCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly offer = input.required<CatalogOfferView>();
  /** 'list' draws one row with fixed columns: text, price, info, coins missing, action. */
  readonly view = input<ViewMode>('cards');
  /**
   * Cards view only: the dense tile (name of up to two lines, the notes line above the footer, the expiry
   * beside the price) instead of the roomier card.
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
  /** Whether the cards view has any note to say: lives, stock, a close deadline or missing coins. */
  protected readonly hasNotes = computed(() => {
    const offer = this.offer();
    if (this.maxLivesReached() || this.livesRoom() !== null || this.missing() > 0) return true;
    if (this.urgentDeal()) return true;
    return this.isCompact()
      ? !!offer.stock.text
      : (!!offer.stock.text && !this.soldOut()) || !!offer.publicationExpiry;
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
