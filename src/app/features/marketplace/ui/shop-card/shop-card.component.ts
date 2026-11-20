import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericItemIcon,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { lackWords } from '../catalog-offer/catalog-offer-view';
import { ShopOffer } from '../catalog-offer/shop-offer-view';
import { ItemIcon3dComponent, MARKET_ART_3D } from '../item-icon-3d/item-icon-3d.component';
import { ItemArtComponent } from '../item-art/item-art.component';

/**
 * Offer of the student's shop as a whole-card action: icon, type and name, effect, the notes that
 * explain why it cannot be bought (or what is left of it), then price, expiry and buy button.
 * A click anywhere on the card buys; the buy button is the keyboard and screen reader control
 * (a native button, so Enter and Space click it and the click reaches the card). A blocked
 * offer swaps the button's label for the reason and stays inert. Presentational: the purchase
 * itself is the page's.
 *
 * In `manage` mode (the professor's catalog) the same card sells nothing: it adds the publication
 * status chip and the sales count, drops the whole-card click, and shows the projected `[actions]`
 * (pause, edit) where the buy button would be.
 */
@Component({
  selector: 'app-shop-card',
  imports: [
    ItemArtComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    ItemIcon3dComponent,
    RouterLink,
    TPipe,
  ],
  host: {
    '(click)': 'onCard()',
    '[class.can-buy]': '!manage() && !blocked()',
    '[class.is-off]': 'manage() && shop().view.paused',
  },
  template: `
    <article class="shop-card">
      <div class="head">
        <span [class]="'icon-box tone-' + shop().view.tone">
          @if (art3d) {
            <app-item-icon-3d
              [kind]="shop().view.kind"
              [tier]="shop().view.tier"
              [variant]="shop().view.variant"
              [size]="40"
              [animated]="!manage()"
            />
          } @else {
            <app-item-art
              [kind]="shop().view.kind"
              [tier]="shop().view.tier"
              [color]="shop().view.variant"
              [size]="40"
            />
          }
        </span>
        <div class="head-text">
          <div class="badges">
            <generic-badge size="sm" appearance="soft" [tone]="shop().view.tone">
              {{ shop().view.typeLabel }}
            </generic-badge>
            @if (manage()) {
              <generic-badge
                size="sm"
                appearance="outline"
                [tone]="shop().view.state === 'ACTIVE' ? 'success' : 'neutral'"
              >
                {{ shop().view.statusLabel }}
              </generic-badge>
            }
          </div>
          <!-- A blocked offer's name leads to its detail page, which explains why it cannot be
               bought; the card click is inert then, so the link never competes with buying. -->
          <h3 class="name" [title]="shop().view.name">
            @if (blocked() && detailLink(); as link) {
              <a genericButton variant="link" [routerLink]="link">{{ shop().view.name }}</a>
            } @else {
              {{ shop().view.name }}
            }
          </h3>
        </div>
      </div>

      @if (shop().view.effect) {
        <p class="effect" [title]="shop().view.effect">{{ shop().view.effect }}</p>
      }

      <div class="notes">
        @if (maxLivesReached()) {
          <p>{{ 'marketplace.shop.maxLivesReached' | t }}</p>
        } @else if (livesRoom(); as count) {
          <p>
            {{
              (count === 1
                ? 'marketplace.shop.livesRoomNoticeOne'
                : 'marketplace.shop.livesRoomNoticeMany'
              ) | t: { count }
            }}
          </p>
        }
        @if (shop().lack > 0 && !shop().soldOut) {
          <p class="lack">{{ lackText().verb }} {{ lackAmount() }} {{ lackText().unit }}</p>
        }
        @if (shop().view.stock.text) {
          <p [class.urgent]="shop().view.stock.urgent">{{ shop().view.stock.text }}</p>
        }
        @if (manage()) {
          <p>{{ shop().view.sold }}</p>
        }
      </div>

      <div class="bottom">
        <span class="price">
          <generic-item-icon kind="coin" [size]="18" aria-hidden="true" />
          <span class="tpi-sr-only">{{ 'marketplace.shop.priceTerm' | t }}</span>
          <span class="tpi-num">{{ priceText() }}</span>
        </span>
        @if (shop().view.publicationExpiry) {
          <span class="expiry">
            <generic-icon name="calendar" [size]="14" />
            {{ shop().view.publicationExpiry }}
          </span>
        }
        <div class="cta">
          @if (manage()) {
            <ng-content select="[actions]" />
          } @else {
            <generic-button
              size="md"
              [variant]="blocked() ? 'secondary' : 'primary'"
              [disabled]="!!blocked()"
              [ariaLabel]="ariaLabel()"
            >
              {{ blockedLabel() || ('marketplace.shop.buy' | t) }}
            </generic-button>
          }
        </div>
      </div>
    </article>
  `,
  styleUrl: './shop-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShopCardComponent {
  private readonly i18n = inject(I18nPort);
  /** Whether the art is the turning 3D item or the kit's sprite (see item-icon-3d.component.ts). */
  protected readonly art3d = MARKET_ART_3D;
  private readonly regionalFormat = inject(RegionalFormatService);

  /** The offer with what decides how it is bought: sold out, off sale, coins missing. */
  readonly shop = input.required<Pick<ShopOffer, 'view' | 'lack' | 'soldOut' | 'unavailable'>>();
  /** The professor's catalog: no purchase, with status, sales and the projected actions. */
  readonly manage = input(false);
  /** The course is archived, so nothing can be bought. */
  readonly courseClosed = input(false);
  /** Student already reached the maximum lives of the course (LIFE offers). */
  readonly maxLivesReached = input(false);
  /** Lives left to the maximum when this LIFE offer grants more, else `null`. */
  readonly livesRoom = input<number | null>(null);
  /** Route of the offer's detail page, linked from the name while the offer is blocked. */
  readonly detailLink = input<readonly (string | number)[] | null>(null);
  readonly buy = output();

  /**
   * Why the offer cannot be bought, in the active language; empty when it can. Precedence: course
   * closed, sold out, off sale, lives cap, coins missing.
   */
  protected readonly blockedLabel = computed(() => {
    this.i18n.lang();
    const { soldOut, unavailable, lack } = this.shop();
    const key = this.courseClosed()
      ? 'courseClosed'
      : soldOut
        ? 'soldOut'
        : unavailable
          ? 'notAvailable'
          : this.maxLivesReached() || this.livesRoom() !== null
            ? 'maxLivesBlocked'
            : lack > 0
              ? 'insufficientBalance'
              : null;
    return key ? this.i18n.t(`marketplace.shop.${key}`) : '';
  });
  protected readonly blocked = computed(() => this.blockedLabel() !== '');

  protected readonly lackText = computed(() => {
    this.i18n.lang();
    return lackWords(this.i18n, this.shop().lack);
  });
  protected readonly lackAmount = computed(() => this.regionalFormat.number(this.shop().lack));
  protected readonly priceText = computed(() => this.regionalFormat.number(this.shop().view.price));

  /** Names the button after its offer and, when blocked, says why. */
  protected readonly ariaLabel = computed(() => {
    this.i18n.lang();
    const name = this.shop().view.name;
    return this.blocked()
      ? this.i18n.t('marketplace.shop.blockedAria', { name, reason: this.blockedLabel() })
      : this.i18n.t('marketplace.shop.buyAria', { name });
  });

  /** Click anywhere on the card, or on its button: buys only while nothing blocks it. */
  protected onCard(): void {
    if (!this.manage() && !this.blocked()) this.buy.emit();
  }
}
