import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericIconName,
  GenericItemIcon,
  Tone,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OfferPublicationState } from '../../data-access/offer-publication';
import { MarketItemCardComponent } from '../market-item-card/market-item-card.component';
import { CatalogOfferView, lackWords } from './catalog-offer-view';
import { ItemIcon3dComponent, MARKET_ART_3D } from '../item-icon-3d/item-icon-3d.component';
import { ItemArtComponent } from '../item-art/item-art.component';

/** Shape and tone of the status next to its text, so the state is not told by colour alone. */
const STATUS_MARKERS: Readonly<
  Record<OfferPublicationState, { readonly icon: GenericIconName; readonly tone: Tone }>
> = {
  ACTIVE: { icon: 'check', tone: 'success' },
  INACTIVE: { icon: 'minus', tone: 'neutral' },
  EXPIRED: { icon: 'clock', tone: 'neutral' },
};

/**
 * One offer of a catalog, drawn as the marketplace item card or, in the `list` view,
 * as a compact row with fixed columns so every row lines up. In `manage` mode
 * (the professor's catalog) it reports the quick toggle and the edit request
 * upward; expired offers can only be edited: pausing or activating them would
 * change a flag the storefront ignores past the deadline. In `shop` mode (the
 * student's vitrina) it offers "Comprar", or says why it cannot be bought.
 * Presentational: it never talks to the backend.
 */
@Component({
  selector: 'app-catalog-offer',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericIcon,
    GenericItemIcon,
    ItemIcon3dComponent,
    MarketItemCardComponent,
    TPipe,
    ItemArtComponent,
  ],
  template: `
    <ng-template #art>
      @if (art3d) {
        <app-item-icon-3d
          class="art-icon"
          [kind]="offer().kind"
          [tier]="offer().tier"
          [variant]="offer().variant"
          [size]="artSize()"
        />
      } @else {
        <app-item-art
          class="art-icon"
          [kind]="offer().kind"
          [tier]="offer().tier"
          [color]="offer().variant"
          [size]="artSize()"
        />
      }
    </ng-template>

    <ng-template #coin>
      <generic-item-icon kind="coin" [size]="18" />
    </ng-template>

    <ng-template #actions>
      @if (shop()) {
        @if (courseClosed()) {
          <generic-button variant="primary" size="sm" [disabled]="true">
            {{ 'marketplace.shop.courseClosed' | t }}
          </generic-button>
        } @else if (soldOut()) {
          <generic-button variant="ghost" size="sm" [disabled]="true">
            {{ 'marketplace.shop.soldOut' | t }}
          </generic-button>
        } @else if (unavailable()) {
          <generic-button variant="ghost" size="sm" [disabled]="true">
            {{ 'marketplace.shop.notAvailable' | t }}
          </generic-button>
        } @else {
          @if (lack() > 0) {
            <span class="lack">
              {{ lackWords().verb }}
              <b class="num">{{ lack() }}</b>
              {{ lackWords().unit }}
            </span>
          }
          <!-- ui-review: shop rows show only Comprar; the manage row's actions live in another template -->
          <generic-button
            variant="primary"
            size="sm"
            [disabled]="lack() > 0"
            [ariaLabel]="buyLabel()"
            (click)="onBuy()"
          >
            {{ 'marketplace.shop.buy' | t }}
          </generic-button>
        }
      } @else if (!readOnly()) {
        @if (canToggle()) {
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="busy()"
            [ariaLabel]="toggleLabel()"
            (click)="onToggle()"
          >
            {{ toggleText() | t }}
          </generic-button>
        }
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="busy()"
          [ariaLabel]="'marketplace.shop.editAria' | t: { name: offer().name }"
          (click)="edit.emit(offer().id)"
        >
          <generic-icon name="edit" [size]="16" />
          {{ 'marketplace.shop.edit' | t }}
        </generic-button>
      }
    </ng-template>

    @if (view() === 'list') {
      <article
        class="row tpi-card tpi-studs"
        [class.is-paused]="offer().paused"
        [class.is-shop]="shop()"
        [class]="toneClass()"
      >
        <div class="art"><ng-container [ngTemplateOutlet]="art" /></div>
        <div class="main">
          <div class="meta">
            <generic-badge size="sm" appearance="soft" [tone]="offer().tone">
              {{ offer().typeLabel }}
            </generic-badge>
            @if (!shop()) {
              <generic-badge
                size="sm"
                appearance="outline"
                [tone]="offer().state === 'ACTIVE' ? 'success' : 'neutral'"
              >
                {{ offer().statusLabel }}
              </generic-badge>
            }
          </div>
          <h2 class="name tpi-offer-name">{{ offer().name }}</h2>
          @if (offer().effect) {
            <p class="effect">{{ offer().effect }}</p>
          }
        </div>
        <dl class="facts">
          <div class="price">
            <dt class="tpi-sr-only">{{ 'marketplace.shop.priceTerm' | t }}</dt>
            <dd>
              <ng-container [ngTemplateOutlet]="coin" />
              {{ offer().price }}
            </dd>
          </div>
          <div>
            <dt class="tpi-sr-only">{{ 'marketplace.shop.stockTerm' | t }}</dt>
            <dd [class.urgent]="offer().stock.urgent">{{ offer().stock.text }}</dd>
          </div>
          @if (!shop()) {
            <div>
              <dt class="tpi-sr-only">{{ 'marketplace.shop.salesTerm' | t }}</dt>
              <dd>{{ offer().sold }}</dd>
            </div>
          }
          @if (offer().publicationExpiry; as expiry) {
            <div class="validity">
              <dt class="tpi-sr-only">{{ 'marketplace.shop.validityTerm' | t }}</dt>
              <dd>{{ expiry }}</dd>
            </div>
          }
        </dl>
        <div class="actions"><ng-container [ngTemplateOutlet]="actions" /></div>
      </article>
    } @else if (!shop()) {
      <!-- The professor's card: compact. The item keeps its tinted strip at the side, as in the
           kit offer card, and price and actions share the footer under a divider. -->
      <generic-card
        padding="none"
        fill
        stack
        class="manage-card"
        [attr.data-off]="offer().paused ? '' : null"
        [topAccent]="offer().stock.urgent ? 'danger' : null"
      >
        <article class="mc" [class.is-paused]="offer().paused" [class]="toneClass()">
          <div class="mc-art"><ng-container [ngTemplateOutlet]="art" /></div>
          <div class="mc-body">
            <div class="mc-meta">
              <generic-badge size="sm" appearance="soft" [tone]="offer().tone">
                {{ offer().typeLabel }}
              </generic-badge>
              <generic-badge
                size="sm"
                appearance="outline"
                [tone]="offer().state === 'ACTIVE' ? 'success' : 'neutral'"
              >
                {{ offer().statusLabel }}
              </generic-badge>
            </div>
            <h2 class="mc-name" [attr.title]="offer().name">{{ offer().name }}</h2>
            <p class="mc-effect" [attr.title]="offer().effect || null">{{ offer().effect }}</p>
            <dl class="mc-facts">
              <div>
                <dt class="visually-hidden">{{ 'marketplace.shop.stockTerm' | t }}</dt>
                <dd [class.urgent]="offer().stock.urgent">{{ offer().stock.text }}</dd>
              </div>
              <div>
                <dt class="visually-hidden">{{ 'marketplace.shop.salesTerm' | t }}</dt>
                <dd>{{ offer().sold }}</dd>
              </div>
              @if (offer().publicationExpiry; as expiry) {
                <div class="mc-validity">
                  <dt class="visually-hidden">{{ 'marketplace.shop.validityTerm' | t }}</dt>
                  <dd>{{ expiry }}</dd>
                </div>
              }
            </dl>
            <div class="mc-foot">
              <p class="mc-price">
                <span class="visually-hidden">{{ 'marketplace.shop.priceTerm' | t }}</span>
                <ng-container [ngTemplateOutlet]="coin" />
                <span class="num">{{ offer().price }}</span>
              </p>
              <div class="mc-actions"><ng-container [ngTemplateOutlet]="actions" /></div>
            </div>
          </div>
        </article>
      </generic-card>
    } @else {
      <app-market-item-card
        [name]="offer().name"
        [typeLabel]="offer().typeLabel"
        [tone]="offer().tone"
        [kind]="offer().kind"
        [tier]="offer().tier"
        [variant]="offer().variant"
        [effect]="offer().effect"
        [paused]="offer().paused"
        [statusLabel]="shop() ? null : offer().statusLabel"
        [statusTone]="statusMarker().tone"
        [statusIcon]="statusMarker().icon"
        [art3d]="art3d"
      >
        <dl facts class="info">
          <div class="info-price">
            <dt class="tpi-sr-only">{{ 'marketplace.shop.priceTerm' | t }}</dt>
            <dd>
              <ng-container [ngTemplateOutlet]="coin" />
              <span class="tpi-num">{{ offer().price }}</span>
            </dd>
          </div>
          <div>
            <dt class="tpi-sr-only">{{ 'marketplace.shop.stockTerm' | t }}</dt>
            <dd [class.urgent]="offer().stock.urgent">{{ offer().stock.text }}</dd>
          </div>
          @if (!shop()) {
            <div>
              <dt class="tpi-sr-only">{{ 'marketplace.shop.salesTerm' | t }}</dt>
              <dd>{{ offer().sold }}</dd>
            </div>
          }
        </dl>
        <ng-container actions [ngTemplateOutlet]="actions" />
      </app-market-item-card>
    }
  `,
  styleUrl: './catalog-offer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogOfferComponent {
  private readonly i18n = inject(I18nPort);

  readonly offer = input.required<CatalogOfferView>();
  readonly view = input<ViewMode>('cards');

  /** `manage` is the professor's catalog, `shop` the student's vitrina. */
  readonly mode = input<'manage' | 'shop'>('manage');

  /** Shop mode: nothing is left to buy. */
  readonly soldOut = input(false);

  /** Shop mode: in stock but not on sale. */
  readonly unavailable = input(false);

  /** Shop mode: coins the student still needs; 0 when the offer is affordable or unknown. */
  readonly lack = input(0);

  /** Shop mode: the course is archived, so nothing can be bought. */
  readonly courseClosed = input(false);

  /** Hides the actions: archived cohort or read-only professor. */
  readonly readOnly = input(false);

  /** A change of this offer is in flight: its actions wait for it. */
  readonly busy = input(false);

  /** Quick pause/activate of the offer. */
  readonly toggleActive = output<number>();

  /**
   * Whether the offer was active when the toggle was pressed: the state may change mid-flight.
   * `null` until pressed (e.g. the card was recreated while busy): the current state is used.
   */
  private readonly toggledFromActive = signal<boolean | null>(null);

  /** @returns the i18n key of the toggle: its action, or the busy text while that change runs */
  protected toggleText(): string {
    const active = this.offer().state === 'ACTIVE';
    if (this.busy()) {
      return (this.toggledFromActive() ?? active)
        ? 'marketplace.shop.pausing'
        : 'marketplace.shop.activating';
    }
    return active ? 'marketplace.shop.pause' : 'marketplace.shop.activate';
  }

  protected onToggle(): void {
    this.toggledFromActive.set(this.offer().state === 'ACTIVE');
    this.toggleActive.emit(this.offer().id);
  }

  /** Open the offer in the editor. */
  readonly edit = output<number>();

  /** Shop mode: the student wants to buy the offer. */
  readonly buy = output<number>();

  /** List rows 36px; the professor's compact card 44px, next to the name. */
  protected readonly artSize = computed(() => (this.view() === 'list' ? 36 : 44));
  /** Whether the art is the 3D item on trial or the kit's sprite (see item-icon-3d.component.ts). */
  protected readonly art3d = MARKET_ART_3D;
  protected readonly statusMarker = computed(() => STATUS_MARKERS[this.offer().state]);
  protected readonly toneClass = computed(() => `tone-${this.offer().tone}`);
  /** Starts with the visible label, then names the offer so every card's button is distinct. */
  protected readonly toggleLabel = computed(() => {
    this.i18n.lang();
    const action = this.i18n.t(
      this.offer().state === 'ACTIVE' ? 'marketplace.shop.pause' : 'marketplace.shop.activate',
    );
    return this.i18n.t('marketplace.shop.toggleAria', { action, name: this.offer().name });
  });
  /**
   * Names the buy button after its offer and, while disabled for lack of coins,
   * says why: the kit button takes no `aria-describedby`, so the reason goes in its name.
   */
  protected readonly buyLabel = computed(() => {
    this.i18n.lang();
    const name = this.offer().name;
    const { verb, unit } = this.lackWords();
    return this.lack() > 0
      ? this.i18n.t('marketplace.shop.buyAriaLack', {
          name,
          verb: verb.toLowerCase(),
          n: this.lack(),
          unit,
        })
      : this.i18n.t('marketplace.shop.buyAria', { name });
  });
  protected readonly shop = computed(() => this.mode() === 'shop');
  protected readonly lackWords = computed(() => {
    this.i18n.lang();
    return lackWords(this.i18n, this.lack());
  });

  protected readonly canToggle = computed(() => this.offer().state !== 'EXPIRED');

  protected onBuy(): void {
    if (this.soldOut() || this.unavailable() || this.courseClosed() || this.lack() > 0) {
      return;
    }
    this.buy.emit(this.offer().id);
  }
}
