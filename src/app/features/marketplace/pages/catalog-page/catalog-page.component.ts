import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  viewChild,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MARKET_FIXED_VIEWPORT_QUERY } from '../../../../core/layout/market-viewport.constants';

import {
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericSearchField,
  GenericRadioGroup,
  GenericCheckbox,
  GenericCard,
  GenericFitPage,
  GenericPageCapacity,
  GenericSelect,
  GenericSelectOption,
  GenericDisclosure,
  GenericRadioOption,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';

import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { parseEnrollmentError } from '../../data-access/enrollment-notice.models';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
  isMarketplaceOfferPublished,
} from '../../data-access/marketplace.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import {
  cancelOrderErrorMessage,
  purchaseErrorMessage,
  purchaseFailureDetails,
  shouldReuseIdempotencyKey,
} from '../../data-access/orders.errors';
import { CreateOrderResponse } from '../../data-access/orders.models';
import { OrderTrackingService } from '../../data-access/order-tracking.service';
import {
  isCancellableOrderStatus,
  isFinalOrderStatus,
  OrderStatus,
} from '../../data-access/order-status.models';
import { normalizeCatalogSearch } from '../../data-access/catalog-search';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';
import { PurchaseIntentRegistry } from '../../data-access/purchase-intent';
import { OrdersService } from '../../data-access/orders.service';
import { toOrderStatusEvent } from '../../data-access/student-orders.models';
import { ShopOffer, toShopOffer } from '../../ui/catalog-offer/shop-offer-view';
import { ShopOfferCardComponent } from '../../ui/shop-offer-card/shop-offer-card.component';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';
import { PurchaseConfirmModalComponent } from '../../ui/purchase-confirm-modal/purchase-confirm-modal.component';
import { OfferPurchaseComponent } from '../../ui/offer-purchase/offer-purchase.component';
import { CancelOrderComponent } from '../../ui/cancel-order/cancel-order.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { DevGodModePanelComponent } from '../dev-god-mode-panel/dev-god-mode-panel.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/**
 * Purchase flow of the storefront. Only one purchase runs at a time: from the
 * request (`processing`) until its order reaches a final status (`accepted` is
 * still running, see `purchase()`); then it goes back to `idle`.
 */
export type PurchaseState =
  | { readonly status: 'idle' }
  | { readonly status: 'processing'; readonly offerId: number }
  | {
      readonly status: 'failed';
      readonly offerId: number;
      readonly message: string;
    }
  | {
      readonly status: 'accepted';
      readonly offerId: number;
      /** The bought offer, which the success step of the confirmation shows. */
      readonly offer: MarketplaceOffer;
      readonly order: CreateOrderResponse;
    };

/** What the purchase confirmation of one offer shows. */
export interface PurchaseView {
  readonly processing: boolean;
  readonly disabled: boolean;
  readonly errorMessage: string | null;
}

const ALL_TYPES = 'ALL';
/** Offers in the showcase (no pager), and per page of the shop before its area is measured. */
const PAGE_SIZE = 6;
const NO_PAGE_SIZE_CHOICES: number[] = [];
/**
 * Fallback for the success step of the purchase confirmation: it normally closes when its check
 * animation ends (~1.7s), but without motion (reduced motion, hidden tab) it closes after this.
 */
export const PURCHASE_SUCCESS_AUTO_CLOSE_MS = 3000;

/**
 * Smallest box an offer needs in each view; the shop fits as many as its results area holds.
 * Compact cards keep the name to one line and the effect to two, so every card has the same,
 * short height.
 */
const CARD_MIN = { width: 340, height: 224 };
// A list row can have a two-line name plus its effect and action. Reserve enough
// height for that real content so the page ends above the visible pager.
const ROW_MIN_HEIGHT = 108;
const GAP = 12;
/** Height kept for the pager and its top margin under the last row. */
const PAGER_SPACE = 56;
/** Layout of the first page before the area is measured, and of the showcase. */
const FIRST_PAGE_LAYOUT = { cols: 3, rows: PAGE_SIZE / 3 };
/**
 * Width a showcase card needs at full size for a grouped seven-digit price ("2.000.000") beside
 * its buy button: 348px measured, plus a little room. On a 1920px screen each card is 362px wide,
 * so there three columns fit.
 */
const SHOWCASE_CARD_WIDTH = 352;

/** Type filter of the shop; the values are the item types, `ALL` shows everything. */
const TYPE_VALUES = [ALL_TYPES, 'SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'] as const;

/**
 * Message for storefront failures that are not about enrollment (those are
 * rendered by `app-course-enrollment-notice`). Branches on `ApiError.slug`,
 * never on the HTTP status alone.
 * @param i18n translation port, read in the active language
 * @param error the failed request
 * @returns the message for the student
 */
export function catalogErrorMessage(i18n: I18nPort, error: unknown): string {
  const slug = error instanceof ApiError ? error.slug : null;

  if (slug === 'access-denied') {
    return i18n.t('marketplace.catalog.error.accessDenied');
  }
  if (slug === 'service-unavailable') {
    return i18n.t('marketplace.catalog.error.serviceUnavailable');
  }
  return i18n.t('marketplace.catalog.error.generic');
}

/** UI state scoped to one course: it goes back to `initial` whenever the course changes. */
function perCourseState<T>(courseId: Signal<string | undefined>, initial: T): WritableSignal<T> {
  return linkedSignal({ source: courseId, computation: () => initial });
}

/**
 * An offer of the shop for its card: the card says nothing about unlimited stock, so that text
 * goes empty and the card leaves the line out.
 */
function forShopCard(shop: ShopOffer): ShopOffer {
  return shop.offer.limitedStock
    ? shop
    : { ...shop, view: { ...shop.view, stock: { text: '', urgent: false } } };
}

/**
 * Student storefront of one course: the head with the wallet, a toolbar with
 * search, sidebar filters and the view toggle, and the offers as compact cards or rows,
 * as many per page as the viewport fits. Filtering runs on the client over the whole catalog: the
 * result count, the pager and the type counts all need every offer, not one
 * server page of a filtered request. Each offer's name leads to its detail page. Buying opens the
 * purchase confirmation, which closes once the order is accepted: the tracking bar follows the
 * order and keeps any ending other than a success. A success reopens the confirmation on its
 * success step, which closes by itself when its check animation ends (with
 * `PURCHASE_SUCCESS_AUTO_CLOSE_MS` as fallback). As the `showcase`
 * widget it previews up to six compact cards; the course header's Tienda tab opens the full
 * catalog.
 */
@Component({
  selector: 'app-catalog-page',
  host: { '[attr.data-market-viewport]': "showcase() ? null : ''" },
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    RouterLink,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericSearchField,
    GenericRadioGroup,
    GenericCheckbox,
    GenericCard,
    GenericFitPage,
    GenericSelect,
    GenericDisclosure,
    GenericSkeleton,
    GenericViewToggle,
    ShopOfferCardComponent,
    CourseEnrollmentNoticeComponent,
    PurchaseConfirmModalComponent,
    OfferPurchaseComponent,
    OrderStatusComponent,
    CancelOrderComponent,
    MarketHeaderComponent,
    CourseClosedNoticeComponent,
    DevGodModePanelComponent,
  ],
  providers: [OrderTrackingService],
  template: `
    <section class="shop" [class.is-showcase]="showcase()">
      @if (!showcase() && courseId()) {
        @let id = courseId()!;
        <app-market-header
          [courseId]="id"
          [courseName]="courseName()"
          [showInventory]="showInventory()"
        />
      }

      <!-- The showcase follows the order inside its heading instead (see below), so its offers
           keep the same rows while a purchase runs. -->
      @if (!showcase()) {
        <!-- Always mounted: the order status live region must exist before its text changes, so
             "Compra en proceso" and any ending other than a success are announced. With nothing to
             show, the bar leaves the layout but stays readable by assistive technology. -->
        <div class="order-tracking-bar" [class.tpi-sr-only]="!showsTrackedOrder()">
          <app-order-status [event]="tracking.event()" />
          @if (tracking.event(); as ev) {
            <!-- Only inside a visible bar: a focusable cancel must never sit in the sr-only one. -->
            @if (showsTrackedOrder() && (isCancellableOrderStatus(ev.status) || cancelNotice())) {
              <app-cancel-order
                [orderId]="ev.orderId"
                [cancellable]="isCancellableOrderStatus(ev.status)"
                [cancelling]="isCancellingOrder()"
                [notice]="cancelNotice()"
                (cancelConfirmed)="onCancelOrder($event)"
              />
            }
          }
        </div>
        @if (tracking.interrupted()) {
          <div role="status" aria-live="polite">
            <p>{{ 'marketplace.purchases.trackingInterrupted' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="tracking.retry()">
              {{ 'marketplace.purchases.checkStatus' | t }}
            </generic-button>
          </div>
        }
      }
      @if (courseClosed()) {
        <app-course-closed-notice audience="student" />
      }

      @if (actionEnrollmentNotice(); as notice) {
        <app-course-enrollment-notice
          [status]="notice.status"
          [title]="notice.title"
          [message]="notice.message"
          [detail]="notice.detail"
          (retry)="clearActionError()"
        />
      }

      @if (!courseId()) {
        <!-- Unreachable through routing (the vitrina is always course/:courseId); kept as a safe fallback. -->
        <generic-empty-state
          [title]="'marketplace.catalog.chooseCourseTitle' | t"
          [description]="'marketplace.catalog.chooseCourseBody' | t"
        >
          <a genericButton action variant="gold" size="sm" routerLink="/marketplace">
            {{ 'marketplace.catalog.chooseCourse' | t }}
          </a>
        </generic-empty-state>
      } @else {
        <div class="store-body" [class.widget-body]="showcase()">
          @if (!showcase()) {
            @if (narrow()) {
              <generic-disclosure
                class="mobile-filters"
                [title]="'marketplace.catalog.store.filters' | t"
              >
                <aside class="filters" [attr.aria-label]="'marketplace.catalog.store.filters' | t">
                  <generic-radio-group
                    name="store-type"
                    [label]="'marketplace.catalog.store.typeLabel' | t"
                    [options]="typeOptions()"
                    [value]="typeFilter()"
                    (valueChange)="typeFilter.set($event ?? 'ALL')"
                  />
                  <fieldset class="checks">
                    <legend>{{ 'marketplace.catalog.store.priceLabel' | t }}</legend>
                    <generic-checkbox
                      [label]="'marketplace.catalog.store.affordable' | t"
                      [description]="affordableHint()"
                      [checked]="affordableOnly()"
                      (checkedChange)="affordableOnly.set($event)"
                      [disabled]="balance() === null || balance() === undefined"
                    />
                  </fieldset>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="!hasFilters()"
                    (click)="clearFilters()"
                  >
                    {{ 'marketplace.catalog.clear' | t }}
                  </generic-button>
                </aside>
              </generic-disclosure>
            } @else {
              <aside class="filters" [attr.aria-label]="'marketplace.catalog.store.filters' | t">
                <generic-radio-group
                  name="store-type"
                  [label]="'marketplace.catalog.store.typeLabel' | t"
                  [options]="typeOptions()"
                  [value]="typeFilter()"
                  (valueChange)="typeFilter.set($event ?? 'ALL')"
                />
                <fieldset class="checks">
                  <legend>{{ 'marketplace.catalog.store.priceLabel' | t }}</legend>
                  <generic-checkbox
                    [label]="'marketplace.catalog.store.affordable' | t"
                    [description]="affordableHint()"
                    [checked]="affordableOnly()"
                    (checkedChange)="affordableOnly.set($event)"
                    [disabled]="balance() === null || balance() === undefined"
                  />
                </fieldset>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="!hasFilters()"
                  (click)="clearFilters()"
                >
                  {{ 'marketplace.catalog.clear' | t }}
                </generic-button>
              </aside>
            }
          }
          <section class="results">
            @if (showcase()) {
              <header class="showcase-heading">
                <h2>{{ 'marketplace.catalog.shopTitle' | t }}</h2>
                <!-- The order on one line of the heading, never a band of its own: the offers keep
                     their rows while it runs. Always mounted, like the shop's bar, so its live
                     region announces every change; with nothing to show it is visually hidden. -->
                <div class="showcase-tracking" [class.tpi-sr-only]="!showsTrackedOrder()">
                  <app-order-status [event]="tracking.event()" [inline]="true" />
                  @if (tracking.event(); as ev) {
                    @if (
                      showsTrackedOrder() && (isCancellableOrderStatus(ev.status) || cancelNotice())
                    ) {
                      <app-cancel-order
                        [orderId]="ev.orderId"
                        [cancellable]="isCancellableOrderStatus(ev.status)"
                        [cancelling]="isCancellingOrder()"
                        [notice]="cancelNotice()"
                        [inline]="true"
                        (cancelConfirmed)="onCancelOrder($event)"
                      />
                    }
                  }
                </div>
                @if (tracking.interrupted()) {
                  <div class="showcase-interrupted" role="status" aria-live="polite">
                    <p [title]="'marketplace.purchases.trackingInterrupted' | t">
                      {{ 'marketplace.purchases.trackingInterrupted' | t }}
                    </p>
                    <generic-button variant="ghost" size="sm" (click)="tracking.retry()">
                      {{ 'marketplace.purchases.checkStatus' | t }}
                    </generic-button>
                  </div>
                }
                <a
                  genericButton
                  variant="link"
                  size="sm"
                  [routerLink]="['/marketplace/course', courseId(), 'catalog']"
                >
                  {{ 'marketplace.catalog.fullCatalog' | t }}
                </a>
              </header>
            } @else {
              <generic-card class="toolbar-card" padding="sm">
                <div class="toolbar">
                  <generic-search-field
                    class="search"
                    size="lg"
                    [label]="'marketplace.catalog.store.searchLabel' | t"
                    [placeholder]="'marketplace.catalog.searchPlaceholder' | t"
                    [clearLabel]="'marketplace.catalog.store.clearSearch' | t"
                    [(value)]="searchQuery"
                  />
                  <p class="count" role="status">
                    @if (!catalog.isLoading() && !catalog.error()) {
                      {{ 'marketplace.catalog.store.results' | t: { n: shownOffers().length } }}
                    }
                  </p>
                  <generic-select
                    class="sort-select"
                    [ariaLabel]="'marketplace.catalog.store.sortLabel' | t"
                    [options]="sortOptions()"
                    [value]="sort()"
                    (valueChange)="onSortChange($event)"
                  />
                  <generic-view-toggle
                    class="view-switch"
                    [groupLabel]="'marketplace.catalog.viewLabel' | t"
                    [cardsLabel]="'marketplace.catalog.store.viewCards' | t"
                    [cardsTitle]="'marketplace.catalog.store.viewCardsTitle' | t"
                    [listLabel]="'marketplace.catalog.store.viewList' | t"
                    [listTitle]="'marketplace.catalog.store.viewListTitle' | t"
                    [(mode)]="view"
                  />
                </div>
              </generic-card>
            }
            <div
              #offersArea
              class="offers-area"
              tabindex="-1"
              [attr.aria-label]="'marketplace.catalog.store.resultsLabel' | t"
              genericFitPage
              [itemWidth]="
                showcase() ? showcaseCardWidth : view() === 'cards' ? cardMin.width : 340
              "
              [itemHeight]="view() === 'cards' ? cardHeight : rowHeight"
              [gap]="gap"
              [footerHeight]="showcase() ? 0 : pagerSpace"
              [maxColumns]="view() === 'list' || narrow() ? 1 : 999"
              (capacityChange)="onFitCapacityChange($event)"
            >
              @if (catalog.isLoading()) {
                <div aria-busy="true">
                  <div class="offers" aria-hidden="true">
                    @for (placeholder of loadingPlaceholders; track placeholder) {
                      <generic-skeleton variant="card" />
                    }
                  </div>
                  <p class="tpi-sr-only" role="status">{{ 'marketplace.catalog.opening' | t }}</p>
                </div>
              } @else if (catalog.error()) {
                @if (catalogEnrollmentNotice(); as notice) {
                  <app-course-enrollment-notice
                    [status]="notice.status"
                    [title]="notice.title"
                    [message]="notice.message"
                    [detail]="notice.detail"
                    (retry)="catalog.reload()"
                  />
                } @else {
                  <generic-empty-state
                    [title]="'marketplace.catalog.openFailedTitle' | t"
                    [description]="errorMessage()"
                  >
                    <generic-button action variant="ghost" size="sm" (click)="catalog.reload()">
                      {{ 'marketplace.catalog.retry' | t }}
                    </generic-button>
                  </generic-empty-state>
                }
              } @else if (offers().length === 0) {
                <generic-empty-state
                  [title]="'marketplace.catalog.emptyTitle' | t: { name: displayName() }"
                  [description]="'marketplace.catalog.emptyDescription' | t"
                >
                  <generic-item-icon icon kind="chest" [size]="56" />
                </generic-empty-state>
              } @else {
                @if (pageOffers().length === 0) {
                  <generic-empty-state [description]="'marketplace.catalog.noMatch' | t">
                    <generic-icon icon name="search" [size]="28" />
                    <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                      {{ 'marketplace.catalog.clear' | t }}
                    </generic-button>
                  </generic-empty-state>
                } @else {
                  <div
                    class="offers"
                    role="list"
                    [attr.data-view]="showcase() ? 'cards' : view()"
                    [style.--cols]="layout().cols"
                    [style.--rows]="layout().rows"
                    [style.--row-height.px]="view() === 'cards' ? cardHeight : rowHeight"
                  >
                    @for (shopOffer of pageOffers(); track shopOffer.view.id) {
                      <app-shop-offer-card
                        role="listitem"
                        [offer]="shopOffer.view"
                        [view]="showcase() ? 'cards' : view()"
                        [compact]="true"
                        [soldOut]="shopOffer.soldOut"
                        [unavailable]="shopOffer.unavailable"
                        [lack]="shopOffer.lack"
                        [courseClosed]="courseClosed()"
                        [maxLivesReached]="isMaxLivesOffer(shopOffer.offer)"
                        [partialLives]="partialLivesOf(shopOffer.offer)"
                        [detailLink]="[
                          '/marketplace/course',
                          shopOffer.offer.courseId,
                          'offers',
                          shopOffer.offer.id,
                        ]"
                        (buy)="openPurchaseDialog(shopOffer.offer)"
                      />
                    }
                  </div>

                  @if (showcase()) {
                    <!-- A selection of the offers, no pager: the Tienda tab lists them all. -->
                  } @else if (shownOffers().length > pageSize()) {
                    <generic-pagination
                      appAnnouncePagination
                      [noun]="'marketplace.catalog.noun' | t"
                      [total]="shownOffers().length"
                      [pageSize]="pageSize()"
                      [pageSizeOptions]="noPageSizeChoices"
                      [page]="page()"
                      [showingLabel]="'common.pagination.showing' | t"
                      [ofLabel]="'common.pagination.of' | t"
                      [pageSizeLabel]="'common.pagination.pageSize' | t"
                      [navLabel]="'common.pagination.nav' | t"
                      [previousLabel]="'common.pagination.previous' | t"
                      [nextLabel]="'common.pagination.next' | t"
                      [pageLabel]="'common.pagination.page' | t"
                      (pageChange)="changePage($event)"
                    />
                  } @else {
                    <!-- Keeps the pager's room, so the cards keep their size when everything fits one page. -->
                    <div class="pager-slot" aria-hidden="true"></div>
                  }
                }
              }
            </div>
          </section>
        </div>
      }
    </section>

    <app-purchase-confirm-modal
      [offer]="selectedOffer()"
      [balance]="balance()"
      [failed]="!!selectedPurchase()?.view.errorMessage"
      [success]="purchaseSuccess()"
      [partialLives]="selectedOffer() ? partialLivesOf(selectedOffer()!) : null"
      [(open)]="isConfirmOpen"
      (openChange)="onConfirmOpenChange($event)"
      (successAnimationDone)="closePurchaseSuccess()"
    >
      @if (selectedPurchase(); as selected) {
        <div footer>
          <app-offer-purchase
            [processing]="selected.view.processing"
            [disabled]="selected.view.disabled"
            [errorMessage]="selected.view.errorMessage"
            [price]="selected.offer.coinPrice"
            (cancelled)="isConfirmOpen.set(false)"
            (purchase)="purchase(selected.offer)"
          />
        </div>
      }
    </app-purchase-confirm-modal>

    @if (!showcase()) {
      <app-dev-god-mode-panel [courseId]="courseId()" />
    }
  `,
  styleUrl: './catalog-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly marketplace = inject(MarketplaceService);
  private readonly orders = inject(OrdersService);
  readonly tracking = inject(OrderTrackingService);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly header = inject(MarketHeaderDataService);

  /**
   * Keys kept for a safe retry, one per course and offer: buying another offer, or
   * the same offer in another course, never overwrites nor reuses them.
   */
  private readonly intents = new PurchaseIntentRegistry();
  private activeRequest: symbol | null = null;

  readonly courseId = input<string>();

  /** Compact storefront widget; shares the complete purchase flow with the catalog. */
  readonly showcase = input(false);
  /** Lets the showcase refresh its independent account and inventory queries. */
  readonly resourcesChanged = output<void>();

  private readonly context = inject(CourseMarketContextService);

  /** Display name of the course in the hub header, or `null` while unknown. */
  readonly courseName = this.context.courseName(() => this.courseId());

  readonly displayName = computed(() => {
    this.i18n.lang();
    return this.courseName() ?? this.i18n.t('marketplace.catalog.thisCourse');
  });

  /** Courses archived the course: the vitrina stays visible but nothing can be bought. */
  readonly courseClosed = this.context.courseClosed(() => this.courseId());

  readonly showInventory = this.context.canSeeOwnInventory;

  /** Coins of the student in this course: `undefined` while loading, `null` when unavailable. */
  readonly balance = computed(() => {
    const wallet = this.header.walletOf(this.courseId());
    return wallet ? wallet.available : wallet;
  });

  /** Each type with how many published offers it has, whatever the other filters say. */
  readonly typeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    const published = this.publishedOffers();
    return TYPE_VALUES.map(value => {
      const count =
        value === ALL_TYPES
          ? published.length
          : published.filter(offer => offer.itemType === value).length;
      return {
        value,
        label: `${this.i18n.t(`marketplace.catalog.types.${value}`)} (${count})`,
      };
    });
  });
  private readonly offersArea = viewChild<ElementRef<HTMLElement>>('offersArea');
  /** Phones and short windows stack everything and scroll, so the page size stops following the height. */
  protected readonly narrow = signal(false);
  protected readonly cardMin = CARD_MIN;
  protected readonly showcaseCardWidth = SHOWCASE_CARD_WIDTH;
  protected readonly rowMinHeight = ROW_MIN_HEIGHT;
  protected readonly gap = GAP;
  protected readonly pagerSpace = PAGER_SPACE;
  readonly fitCapacity = signal<GenericPageCapacity | null>(null);

  onFitCapacityChange(cap: GenericPageCapacity): void {
    this.fitCapacity.set(cap);
  }
  protected readonly cardHeight = CARD_MIN.height;
  protected readonly rowHeight = ROW_MIN_HEIGHT;

  protected readonly layout = computed(() => {
    // Phones scroll, so the showcase keeps its six offers there.
    if (this.showcase() && this.narrow()) return FIRST_PAGE_LAYOUT;
    if (this.showcase()) {
      const cap = this.fitCapacity();
      if (!cap) return FIRST_PAGE_LAYOUT;
      return {
        cols: Math.min(FIRST_PAGE_LAYOUT.cols, cap.columns),
        rows: Math.min(FIRST_PAGE_LAYOUT.rows, cap.rows),
      };
    }
    if (this.narrow()) return { cols: 1, rows: 8 };
    const cap = this.fitCapacity();
    if (!cap) return FIRST_PAGE_LAYOUT;
    return { cols: cap.columns, rows: cap.rows };
  });
  protected readonly pageSize = computed(() => this.layout().cols * this.layout().rows);

  readonly affordableOnly = perCourseState(this.courseId, false);
  readonly sort = perCourseState<string>(this.courseId, 'featured');
  readonly sortOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return ['featured', 'priceAsc', 'priceDesc', 'name'].map(value => ({
      value,
      label: this.i18n.t(`marketplace.catalog.store.sort.${value}`),
    }));
  });

  onSortChange(value: string | undefined): void {
    if (value) {
      this.sort.set(value);
    }
  }
  /** What "Me alcanza" means in coins; empty while the balance is unknown. */
  readonly affordableHint = computed(() => {
    this.i18n.lang();
    const balance = this.balance();
    return typeof balance === 'number'
      ? this.i18n.t('marketplace.catalog.store.affordableHint', { n: balance })
      : '';
  });
  readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;

  /** One card skeleton per offer of the first page while the vitrina opens. */
  protected readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  /** `ALL` or an item type; a plain string because the radio group binds one. */
  readonly typeFilter = perCourseState<string>(this.courseId, ALL_TYPES);
  readonly searchQuery = perCourseState(this.courseId, '');
  readonly view = signal<ViewMode>('cards');

  readonly catalog = this.marketplace.catalog(this.courseId);
  readonly offers = computed(() => (this.catalog.error() ? [] : (this.catalog.value() ?? [])));

  /** What the student's storefront sells: unpublished offers never show. */
  private readonly publishedOffers = computed(() =>
    this.offers().filter(isMarketplaceOfferPublished),
  );

  /** Offers left by the type filter and the search (name, description and effect). */
  readonly shownOffers = computed(() => {
    const type = this.typeFilter();
    const query = normalizeCatalogSearch(this.searchQuery());
    const filtered = this.publishedOffers().filter(
      offer =>
        (type === ALL_TYPES || offer.itemType === type) &&
        (!query ||
          [offer.name, offer.description, offer.configuration?.effectSummary].some(field =>
            normalizeCatalogSearch(field ?? '').includes(query),
          )),
    );
    const balance = this.balance();
    const result =
      this.affordableOnly() && typeof balance === 'number'
        ? filtered.filter(offer => offer.coinPrice <= balance && isMarketplaceOfferAvailable(offer))
        : filtered;
    switch (this.sort()) {
      case 'priceAsc':
        return result.sort((a, b) => a.coinPrice - b.coinPrice);
      case 'priceDesc':
        return result.sort((a, b) => b.coinPrice - a.coinPrice);
      case 'name':
        return result.sort((a, b) => a.name.localeCompare(b.name));
      default:
        return result;
    }
  });

  /** Any search, type or balance filter is on: "Limpiar filtros" has something to clear. */
  readonly hasFilters = computed(
    () => this.searchQuery() !== '' || this.typeFilter() !== ALL_TYPES || this.affordableOnly(),
  );

  /** Page the user asked for; the first one again whenever the course, filters, order or view change. */
  readonly requestedPage = linkedSignal({
    source: () =>
      `${this.courseId()}|${this.typeFilter()}|${this.searchQuery()}|${this.affordableOnly()}|${this.sort()}|${this.view()}`,
    computation: () => 0,
  });

  /** The page shown: the requested one, pulled back when the list shrinks below it. */
  readonly page = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.shownOffers().length / this.pageSize()) - 1);
    return Math.min(this.requestedPage(), lastPage);
  });

  readonly pageOffers = computed(() => {
    const size = this.pageSize();
    const start = this.page() * size;
    const balance = this.balance();
    this.i18n.lang();
    return this.shownOffers()
      .slice(start, start + size)
      .map(offer => forShopCard(toShopOffer(this.i18n, offer, balance)));
  });

  readonly errorMessage = computed(() => {
    this.i18n.lang();
    return catalogErrorMessage(this.i18n, this.catalog.error());
  });

  /** Parsed enrollment notice when the catalog query fails due to enrollment checks. */
  readonly catalogEnrollmentNotice = computed(() => {
    this.i18n.lang();
    return parseEnrollmentError(this.i18n, this.catalog.error());
  });

  /** Captured action error during interactions or purchase flows. */
  readonly actionError = perCourseState<unknown>(this.courseId, null);

  /** Parsed enrollment notice when an explicit user action fails due to enrollment checks. */
  readonly actionEnrollmentNotice = computed(() => {
    this.i18n.lang();
    return parseEnrollmentError(this.i18n, this.actionError());
  });

  /** Account state (lives and limits) of this course from Accounting. */
  readonly accountState = computed(() => this.header.accountOf(this.courseId()));

  /** Whether a LIFE offer is blocked because student has reached maximum lives. */
  isMaxLivesOffer(offer: MarketplaceOffer): boolean {
    if (offer.itemType !== 'LIFE') return false;
    const account = this.accountState();
    return !!account && account.currentLives >= account.maxLives;
  }

  /**
   * If buying this LIFE offer exceeds maxLives, returns the count of lives that will actually be credited.
   * Returns null if not a LIFE offer, if at or above max, or if it fits within max.
   */
  partialLivesOf(offer: MarketplaceOffer): number | null {
    if (offer.itemType !== 'LIFE') return null;
    const account = this.accountState();
    if (!account) return null;
    const { currentLives, maxLives } = account;
    if (currentLives >= maxLives) return null;
    const livesGranted = offer.configuration?.livesGranted ?? 1;
    if (currentLives + livesGranted > maxLives) {
      return maxLives - currentLives;
    }
    return null;
  }

  readonly selectedOffer = perCourseState<MarketplaceOffer | null>(this.courseId, null);
  readonly isConfirmOpen = perCourseState(this.courseId, false);
  /** Item of the confirmed purchase while the confirmation shows its success step, or `null`. */
  readonly purchaseSuccess = perCourseState<{ readonly name: string } | null>(this.courseId, null);
  private successTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Purchase flow, reset when the course changes. Its failures are shown inside the
   * offer modal, where the student confirmed, and are not routed to `actionError`:
   * the page-level notice would sit behind the modal and repeat the same alert.
   */
  readonly purchaseState = perCourseState<PurchaseState>(this.courseId, { status: 'idle' });
  /** True while a purchase is running: every other purchase stays blocked. */
  private readonly isPurchaseRunning = computed(() => isRunning(this.purchaseState()));
  /**
   * Offer open in the modal with its purchase view, or `null`. Derived here so the
   * modal's `@if` keeps the `[footer]` wrapper as its only root node, which
   * content projection into the `[footer]` slot requires (NG8011). It is `null` while
   * the modal is closed, so the purchase actions (and their `Enter` shortcut, which
   * listens on the document) only exist while the dialog is open.
   */
  readonly selectedPurchase = computed(() => {
    const offer = this.selectedOffer();
    if (!offer || !this.isConfirmOpen() || this.purchaseSuccess()) {
      return null;
    }
    this.i18n.lang();
    return { offer, view: this.purchaseViewFor(offer) };
  });

  /** The tracking bar has an order to show; a confirmed one says nothing there (its success step does). */
  protected readonly showsTrackedOrder = computed(() => {
    const event = this.tracking.event();
    return !!event && event.status !== 'CONFIRMED';
  });

  readonly isCancellingOrder = signal(false);
  readonly cancelNotice = signal<string | null>(null);
  protected readonly isCancellableOrderStatus = isCancellableOrderStatus;

  constructor() {
    const canMeasure = (): boolean =>
      typeof ResizeObserver !== 'undefined' && typeof globalThis.matchMedia !== 'undefined';
    afterNextRender(() => {
      if (!canMeasure()) return;
      const query = globalThis.matchMedia(MARKET_FIXED_VIEWPORT_QUERY);
      this.narrow.set(!query.matches);
      const onMedia = (event: MediaQueryListEvent): void => this.narrow.set(!event.matches);
      query.addEventListener('change', onMedia);
      this.destroyRef.onDestroy(() => query.removeEventListener('change', onMedia));
    });
    this.destroyRef.onDestroy(() => this.clearSuccessTimer());
    effect(() => {
      this.courseId();
      this.clearSuccessTimer();
      this.activeRequest = null;
      this.tracking.reset();
      this.isCancellingOrder.set(false);
      this.cancelNotice.set(null);
    });
    effect(() => {
      const event = this.tracking.event();
      const state = this.purchaseState();
      if (event && !isCancellableOrderStatus(event.status)) {
        this.cancelNotice.set(null);
      }
      if (
        event &&
        state.status === 'accepted' &&
        event.orderId === String(state.order.orderId) &&
        event.courseId === this.courseId() &&
        isFinalOrderStatus(event.status)
      ) {
        // The confirmation closed when the order was accepted. A success reopens it on its
        // success step; any other ending stays in the tracking bar, whose live region announces it.
        this.purchaseState.set({ status: 'idle' });
        if (event.status === 'CONFIRMED') {
          untracked(() => this.showPurchaseSuccess(state.offer));
        }
        this.catalog.reload();
        this.resourcesChanged.emit();
        // Every final status refreshes the shared balances (also REJECTED/EXPIRED release the
        // reserved coins), which the shop and the header both read.
        this.header.reloadAccount();
      }
    });
  }

  changePage(page: number): void {
    this.requestedPage.set(page);
    this.offersArea()?.nativeElement.focus({ preventScroll: true });
  }

  clearFilters(): void {
    this.affordableOnly.set(false);
    this.typeFilter.set(ALL_TYPES);
    this.searchQuery.set('');
  }

  openPurchaseDialog(offer: MarketplaceOffer): void {
    if (this.isMaxLivesOffer(offer)) {
      return;
    }
    this.endPurchaseSuccess();
    this.dismissFailedPurchase(offer);
    this.selectedOffer.set(offer);
    this.isConfirmOpen.set(true);
  }

  /** Derives the purchase confirmation of `offer` from the single purchase state. */
  purchaseViewFor(offer: MarketplaceOffer): PurchaseView {
    const state = this.purchaseState();
    const isThisOffer = state.status !== 'idle' && state.offerId === offer.id;
    const running = isRunning(state);
    return {
      processing: running && isThisOffer,
      disabled:
        this.courseClosed() ||
        !isMarketplaceOfferAvailable(offer) ||
        this.isMaxLivesOffer(offer) ||
        (running && !isThisOffer),
      errorMessage: state.status === 'failed' && isThisOffer ? state.message : null,
    };
  }

  /** Requests the order for `offer`, reusing the idempotency key only for a safe retry. */
  purchase(offer: MarketplaceOffer): void {
    if (
      this.isPurchaseRunning() ||
      this.courseClosed() ||
      !isMarketplaceOfferAvailable(offer) ||
      this.isMaxLivesOffer(offer) ||
      offer.courseId !== this.courseId()
    ) {
      return;
    }
    const intentCourseId = this.courseId();
    const requestToken = Symbol('purchase-request');
    this.activeRequest = requestToken;
    const idempotencyKey = this.intents.acquire(offer.courseId, offer.id);
    this.purchaseState.set({ status: 'processing', offerId: offer.id });

    this.orders
      .createOrder({ offerId: offer.id, courseId: offer.courseId, idempotencyKey })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: order => {
          if (this.courseId() !== intentCourseId || this.activeRequest !== requestToken) return;
          this.intents.release(offer.courseId, offer.id, idempotencyKey);
          this.settlePurchase(offer.id, {
            status: 'accepted',
            offerId: offer.id,
            offer,
            order,
          });
          // The confirmation is done once the order is accepted; the tracking bar follows it.
          // A confirmation of another offer, opened meanwhile, stays open.
          if (this.selectedOffer()?.id === offer.id) {
            this.isConfirmOpen.set(false);
          }
          this.tracking.start({
            orderId: String(order.orderId),
            courseId: offer.courseId,
            offerId: offer.id,
            status: order.status as OrderStatus,
            createdAt: order.createdAt,
          });
        },
        error: (error: unknown) => {
          if (this.courseId() !== intentCourseId || this.activeRequest !== requestToken) return;
          this.logger.error('Marketplace purchase request failed', {
            offerId: offer.id,
            courseId: offer.courseId,
            idempotencyKey,
            ...purchaseFailureDetails(error),
            error,
          });
          if (!shouldReuseIdempotencyKey(error)) {
            this.intents.release(offer.courseId, offer.id, idempotencyKey);
          }
          this.settlePurchase(offer.id, {
            status: 'failed',
            offerId: offer.id,
            message: purchaseErrorMessage(this.i18n, error),
          });
        },
      });
  }

  clearActionError(): void {
    this.actionError.set(null);
  }

  onCancelOrder(orderId: string | number): void {
    if (this.isCancellingOrder()) return;
    const requestCourseId = this.courseId();
    const trackedOrderId = this.tracking.event()?.orderId;
    if (!requestCourseId || trackedOrderId !== String(orderId)) return;

    this.isCancellingOrder.set(true);
    this.cancelNotice.set(null);
    this.orders
      .cancelOrder(orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: cancelledOrder => {
          if (
            this.courseId() !== requestCourseId ||
            this.tracking.event()?.orderId !== String(orderId)
          ) {
            return;
          }
          this.isCancellingOrder.set(false);
          this.cancelNotice.set(null);
          this.tracking.start(toOrderStatusEvent(cancelledOrder, requestCourseId));
          this.catalog.reload();
          this.header.reloadAccount();
          this.resourcesChanged.emit();
        },
        error: (error: unknown) => {
          if (
            this.courseId() !== requestCourseId ||
            this.tracking.event()?.orderId !== String(orderId)
          ) {
            return;
          }
          this.isCancellingOrder.set(false);
          this.cancelNotice.set(cancelOrderErrorMessage(this.i18n, error));
        },
      });
  }

  /** Closing the confirmation (X, Esc or backdrop) also ends its success step. */
  onConfirmOpenChange(open: boolean): void {
    if (!open) {
      this.endPurchaseSuccess();
    }
  }

  /** The success step closes by itself once its check animation ends (or its fallback fires). */
  closePurchaseSuccess(): void {
    if (!this.purchaseSuccess()) {
      return;
    }
    this.isConfirmOpen.set(false);
    this.endPurchaseSuccess();
  }

  /**
   * Turns the confirmation into its success step for `offer`, which closes by itself when its check
   * animation ends or, as a fallback, after `PURCHASE_SUCCESS_AUTO_CLOSE_MS`; the student can close
   * it earlier with the X or Esc.
   */
  private showPurchaseSuccess(offer: MarketplaceOffer): void {
    this.clearSuccessTimer();
    this.selectedOffer.set(offer);
    this.purchaseSuccess.set({ name: offer.name });
    this.isConfirmOpen.set(true);
    this.successTimer = setTimeout(() => {
      this.successTimer = null;
      this.closePurchaseSuccess();
    }, PURCHASE_SUCCESS_AUTO_CLOSE_MS);
  }

  private endPurchaseSuccess(): void {
    this.clearSuccessTimer();
    this.purchaseSuccess.set(null);
  }

  private clearSuccessTimer(): void {
    if (this.successTimer !== null) {
      clearTimeout(this.successTimer);
      this.successTimer = null;
    }
  }

  /**
   * Side effect of opening an offer: a failed purchase of a DIFFERENT offer is
   * dismissed, so its message never follows the student around. Reopening the
   * same offer keeps the failure visible next to its retry.
   */
  private dismissFailedPurchase(offer: MarketplaceOffer): void {
    const state = this.purchaseState();
    if (state.status === 'failed' && state.offerId !== offer.id) {
      this.purchaseState.set({ status: 'idle' });
    }
  }

  /**
   * Applies the answer of a request only while it is still the running purchase:
   * after a course change the state went back to `idle`, and a late answer from the
   * previous course must neither block nor report on the new one.
   */
  private settlePurchase(offerId: number, next: PurchaseState): void {
    this.purchaseState.update(current =>
      current.status === 'processing' && current.offerId === offerId ? next : current,
    );
  }
}

function isRunning(state: PurchaseState): boolean {
  return state.status === 'processing' || state.status === 'accepted';
}
