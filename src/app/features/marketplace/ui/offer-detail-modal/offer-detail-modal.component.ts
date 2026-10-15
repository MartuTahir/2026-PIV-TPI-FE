import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import {
  GenericBadge,
  GenericCard,
  GenericItemIcon,
  GenericModal,
  GenericStatusIcon,
  GenericStatusTone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { MascotComponent, MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { describePrice } from '../../data-access/offer-effect.text';
import { PurchaseOutcome, PurchaseOutcomeKind } from '../../data-access/purchase-outcome';
import { lackWords } from '../catalog-offer/catalog-offer-view';
import { ShopOffer, toShopOffer } from '../catalog-offer/shop-offer-view';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/** Status icon tone of each purchase outcome. */
const OUTCOME_TONE: Record<PurchaseOutcomeKind, GenericStatusTone> = {
  success: 'success',
  warning: 'warning',
  failure: 'danger',
};

/**
 * Purchase confirmation modal of the student shop: what is being bought, what it
 * costs and what is left, on a card the mascot peeks over (as on the login). Once the
 * order ends, the same dialog turns into its result step ("¡Compra exitosa!" or why it
 * failed) instead of opening a second one. Purely presentational: the purchase itself
 * lives in the projected `[footer]` content.
 */
@Component({
  selector: 'app-offer-detail-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericCard,
    GenericItemIcon,
    GenericModal,
    GenericStatusIcon,
    MascotComponent,
    TPipe,
  ],
  template: `
    <generic-modal [(open)]="open" [title]="title()" size="md">
      <!-- Always rendered, so the result is announced when it replaces the confirmation. -->
      <p class="visually-hidden" aria-live="polite" aria-atomic="true">
        @if (outcome(); as result) {
          {{ result.title }}. {{ result.detail }}
        }
      </p>
      @if (shop(); as current) {
        <div class="detail">
          <!-- Same staging as the login: the mascot peeks over the top edge of the card. -->
          <div class="rig">
            <app-mascot [mood]="mood()" />
            <generic-card padding="md">
              @if (outcome(); as result) {
                <!-- Visual only: the live region above announces the result once. -->
                <div class="result" [class]="'tone-' + result.kind" aria-hidden="true">
                  <generic-status-icon [tone]="outcomeTone()" [size]="44" />
                  <h3 class="tpi-offer-name">{{ current.offer.name }}</h3>
                  <p>{{ result.detail }}</p>
                </div>
              } @else {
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
                      {{ current.offer.description || ('marketplace.shop.noDescription' | t) }}
                    </p>
                  </div>
                </div>
              }
            </generic-card>
          </div>

          @if (!outcome()) {
            <dl class="facts">
              <div>
                <dt>{{ 'marketplace.shop.effect' | t }}</dt>
                <dd>{{ current.view.effect || ('marketplace.shop.noEffect' | t) }}</dd>
              </div>
              <div>
                <dt>{{ 'marketplace.shop.available' | t }}</dt>
                <dd>
                  @if (!current.offer.limitedStock) {
                    {{ 'marketplace.shop.unlimited' | t }}
                  } @else if (
                    current.offer.totalStock !== null && current.offer.totalStock !== undefined
                  ) {
                    <b>{{ current.offer.availableStock ?? 0 }}</b>
                    {{ 'marketplace.shop.of' | t }}
                    <b>{{ current.offer.totalStock }}</b>
                  } @else {
                    <b>{{ current.offer.availableStock ?? 0 }}</b>
                  }
                </dd>
              </div>
              @if (current.view.validity; as expiry) {
                <div>
                  <dt>{{ 'marketplace.shop.validityTerm' | t }}</dt>
                  <dd>{{ expiry }}</dd>
                </div>
              }
            </dl>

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
  styleUrl: './offer-detail-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferDetailModalComponent {
  private readonly i18n = inject(I18nPort);

  readonly offer = input<MarketplaceOffer | null>(null);

  /** Coins of the student in the course; `null` or `undefined` when unknown (the balance block hides). */
  readonly balance = input<number | null | undefined>(null);

  /** Result of the finished order; turns the dialog into its result step. */
  readonly outcome = input<PurchaseOutcome | null>(null);

  /** True while the last purchase request failed (the mascot reacts to it). */
  readonly failed = input(false);

  readonly open = model(false);

  protected readonly title = computed(() => {
    this.i18n.lang();
    return this.outcome()?.title ?? this.i18n.t('marketplace.shop.confirmPurchase');
  });

  protected readonly mood = computed<MascotMood>(() => {
    const outcome = this.outcome();
    if (outcome) {
      return outcome.kind === 'success' ? 'happy' : 'oops';
    }
    return this.failed() ? 'oops' : 'idle';
  });

  protected readonly outcomeTone = computed<GenericStatusTone>(() => {
    const outcome = this.outcome();
    return outcome ? OUTCOME_TONE[outcome.kind] : 'info';
  });

  protected readonly shop = computed<ShopOffer | null>(() => {
    const offer = this.offer();
    this.i18n.lang();
    return offer ? toShopOffer(this.i18n, offer, null) : null;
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
