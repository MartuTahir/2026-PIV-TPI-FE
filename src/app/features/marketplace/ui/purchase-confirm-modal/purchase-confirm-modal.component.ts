import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import { GenericBadge, GenericCard, GenericItemIcon, GenericModal } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { MascotVisibilityService } from '../../../../core/mascot/mascot-visibility.service';
import { MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { PlatformMascotComponent } from '../../../../core/ui/mascot/platform-mascot.component';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { StorefrontOffer } from '../../data-access/offer-detail.models';
import {
  OfferEffectLine,
  describeOfferEffect,
  describePrice,
  describeStock,
} from '../../data-access/offer-effect.text';
import { lackWords } from '../catalog-offer/catalog-offer-view';
import { ShopOffer, toShopOffer } from '../catalog-offer/shop-offer-view';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ItemArtComponent } from '../item-art/item-art.component';

/**
 * Purchase confirmation modal of the student shop: shows the full detail of the item being bought
 * (icon, type/badge, name, description, effect, duration or uses, availability, validity, price,
 * current balance, and balance after purchase), with the mascot peeking above the modal box.
 * It stays open while the order processes, then changes to its success step (`success`) when the
 * purchase is confirmed, which has no footer and is announced politely because the page closes it
 * by itself once its check has drawn itself (`successAnimationDone`). Purely presentational: the
 * purchase itself lives in the projected `[footer]` content.
 */
@Component({
  selector: 'app-purchase-confirm-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericCard,
    GenericItemIcon,
    GenericModal,
    PlatformMascotComponent,
    TPipe,
    ItemArtComponent,
  ],
  template: `
    <generic-modal
      [closeLabel]="'common.actions.close' | t"
      [(open)]="open"
      [title]="title()"
      size="md"
    >
      <!-- Inside the modal: it opens in the browser's top layer, which no outside z-index can beat. -->
      @if (open() && success()) {
        <div class="coin-rain" aria-hidden="true">
          @for (coin of coins; track $index) {
            <span
              class="falling-coin"
              [style.left.%]="coin.left"
              [style.--coin-delay]="coin.delay + 'ms'"
              [style.--coin-drift]="coin.drift + 'px'"
            >
              <generic-item-icon kind="coin" [size]="coin.size" />
            </span>
          }
        </div>
      }
      @if (open() && shop(); as current) {
        <div class="detail">
          <!-- The mascot is positioned relative to the dialog panel so it peeks over the modal's top edge. -->
          <div class="rig">
            @if (mascotKind() !== 'NONE') {
              <app-platform-mascot [kind]="mascotKind()" [mood]="mood()" />
            }
            <generic-card padding="md">
              @if (success(); as done) {
                <div class="result" role="status" aria-live="polite" aria-atomic="true">
                  <!-- The ring draws itself, then the tick; the short pop after it is the hold
                       whose end tells the page to close. The text carries the meaning. The ring
                       is a rect so its corners follow the appearance (square in arcade, round in
                       sober) from CSS. -->
                  <svg
                    class="check"
                    viewBox="0 0 52 52"
                    aria-hidden="true"
                    focusable="false"
                    (animationend)="onCheckAnimationEnd($event)"
                  >
                    <rect class="check-ring" x="3" y="3" width="46" height="46" pathLength="1" />
                    <path class="check-tick" d="M15 27 l7.5 7.5 L37 19" pathLength="1" />
                  </svg>
                  <h3 class="tpi-offer-name">{{ done.name }}</h3>
                  <p>{{ successDetailKey() | t: { name: done.name } }}</p>
                </div>
              } @else if (processing()) {
                <div class="result" role="status" aria-live="polite" aria-atomic="true">
                  <h3 class="tpi-offer-name">{{ current.offer.name }}</h3>
                  <p>{{ 'marketplace.shop.processing' | t }}</p>
                </div>
              } @else {
                <div class="item" [class]="'tone-' + current.view.tone">
                  <div class="art">
                    <app-item-art
                      [kind]="current.view.kind"
                      [tier]="current.view.tier"
                      [color]="current.view.variant"
                      [size]="44"
                    />
                  </div>
                  <div class="item-text">
                    <generic-badge size="sm" appearance="soft" [tone]="current.view.tone">
                      {{ badgeLabel() }}
                    </generic-badge>
                    <h3 class="tpi-offer-name">{{ current.offer.name }}</h3>
                    <p>
                      {{ current.offer.description || ('marketplace.shop.noDescription' | t) }}
                    </p>
                  </div>
                </div>
              }
            </generic-card>
          </div>

          @if (!success() && !processing()) {
            @if (facts().length > 0) {
              <dl class="facts">
                @for (row of facts(); track row.label) {
                  <div>
                    <dt>{{ row.label }}</dt>
                    <dd>{{ row.value }}</dd>
                  </div>
                }
              </dl>
            }

            @if (money(); as money) {
              <dl class="balance">
                <dt>{{ 'marketplace.shop.yourBalance' | t }}</dt>
                <dd>{{ money.balance }}</dd>
                <dt>{{ 'marketplace.shop.priceTerm' | t }}</dt>
                <dd class="neg">
                  <span class="visually-hidden">{{ 'marketplace.shop.minus' | t }}</span>
                  <span aria-hidden="true">−</span>
                  {{ money.price }}
                </dd>
                <dt>
                  {{ money.short ? money.words.verb : ('marketplace.shop.youHaveLeft' | t) }}
                </dt>
                <dd [class.neg]="money.short">{{ money.rest }}</dd>
              </dl>
            }
          }
        </div>
      }

      <!-- Re-project the host's [footer] content into GenericModal's own footer slot. -->
      <ng-content select="[footer]" ngProjectAs="[footer]" />
    </generic-modal>
  `,
  styleUrl: './purchase-confirm-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseConfirmModalComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  protected readonly mascotKind = inject(MascotVisibilityService).appMascot;

  /** A bounded, repeatable shower that finishes before the success check closes the modal. */
  protected readonly coins = Array.from({ length: 28 }, (_, index) => ({
    left: 3 + ((index * 37) % 94),
    delay: index * 45,
    drift: ((index * 29) % 120) - 60,
    size: [20, 28, 36][index % 3],
  }));

  readonly offer = input<MarketplaceOffer | null>(null);

  /** Coins of the student in the course; `null` or `undefined` when unknown (the balance block hides). */
  readonly balance = input<number | null | undefined>(null);

  /** True while the last purchase request failed (the mascot reacts to it). */
  readonly failed = input(false);

  /** Waiting for the request or the final order confirmation. */
  readonly processing = input(false);

  /** Item of the confirmed purchase; turns the dialog into its success step (no footer). */
  readonly success = input<{ readonly name: string } | null>(null);

  readonly open = model(false);

  /** The success check finished drawing itself and its hold; the page closes the dialog then. */
  readonly successAnimationDone = output<void>();

  /** Only the hold of the check itself counts: the ring and tick animations bubble up to it. */
  protected onCheckAnimationEnd(event: AnimationEvent): void {
    if (event.target === event.currentTarget) {
      this.successAnimationDone.emit();
    }
  }

  protected readonly title = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.success() ? 'marketplace.shop.purchaseSuccessTitle' : 'marketplace.shop.confirmPurchase',
    );
  });

  /** AI credits do not go to the inventory: LLM adds them to the student's AI credits afterwards. */
  protected readonly successDetailKey = computed(() =>
    this.offer()?.itemType === 'AI_CREDITS'
      ? 'marketplace.shop.purchaseSuccessAiCredits'
      : 'marketplace.shop.purchaseSuccessDetail',
  );

  protected readonly mood = computed<MascotMood>(() => {
    if (this.success()) {
      return 'happy';
    }
    if (this.processing()) return 'thinking';
    return this.failed() ? 'oops' : 'idle';
  });

  protected readonly shop = computed<ShopOffer | null>(() => {
    const offer = this.offer();
    this.i18n.lang();
    return offer ? toShopOffer(this.i18n, offer, null, this.format) : null;
  });

  protected readonly badgeLabel = computed(() => {
    const current = this.shop();
    if (!current) return '';
    const custom = current.offer.badgeLabel?.trim();
    if (custom && custom.length > 0) {
      return custom;
    }
    return current.view.typeLabel;
  });

  protected readonly facts = computed<readonly OfferEffectLine[]>(() => {
    const current = this.shop();
    this.i18n.lang();
    if (!current) {
      return [];
    }
    const { offer, view } = current;
    const config = offer.configuration ?? {};
    const storefront: StorefrontOffer = {
      ...offer,
      totalStock: offer.totalStock ?? null,
      availableStock: offer.availableStock ?? null,
      active: offer.active ?? true,
      configuration: config,
    };
    const effectLines = describeOfferEffect(this.i18n, storefront);
    const effectLabel = this.i18n.t('marketplace.effect.effect');
    const hasEffectLabel = effectLines.some(line => line.label === effectLabel);
    const summary = config.effectSummary?.trim();
    const rows: OfferEffectLine[] = [];

    if (summary && !hasEffectLabel) {
      rows.push({ label: effectLabel, value: summary });
    }
    rows.push(...effectLines);
    if (summary && hasEffectLabel && !effectLines.some(line => line.value === summary)) {
      rows.push({ label: this.i18n.t('marketplace.shop.rowSummary'), value: summary });
    }

    rows.push({
      label: this.i18n.t('marketplace.shop.rowAvailability'),
      value: describeStock(this.i18n, storefront),
    });

    if (view.publicationExpiry) {
      rows.push({
        label: this.i18n.t('marketplace.shop.validityTerm'),
        value: view.publicationExpiry,
      });
    }

    if (typeof this.balance() !== 'number') {
      rows.push({
        label: this.i18n.t('marketplace.shop.priceTerm'),
        value: describePrice(this.i18n, offer.coinPrice),
      });
    }

    return rows;
  });

  protected readonly money = computed(() => {
    const offer = this.offer();
    const balance = this.balance();
    if (!offer || typeof balance !== 'number') {
      return null;
    }
    const left = balance - offer.coinPrice;
    return {
      balance: describePrice(this.i18n, balance),
      price: describePrice(this.i18n, offer.coinPrice),
      rest: describePrice(this.i18n, Math.abs(left)),
      short: left < 0,
      words: lackWords(this.i18n, Math.abs(left)),
    };
  });
}
