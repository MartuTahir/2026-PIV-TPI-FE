import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';
import { ApiError } from '../../../../core/models/problem-details.model';

import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { courseBalance } from '../../data-access/course-balance';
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
  OrderStatusEvent,
} from '../../data-access/order-status.models';
import { describePurchaseOutcome, PurchaseOutcome } from '../../data-access/purchase-outcome';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';
import { marketProblemOf } from '../../data-access/market-api-error';
import { PurchaseIntentRegistry } from '../../data-access/purchase-intent';
import { OrdersService } from '../../data-access/orders.service';
import { toOrderStatusEvent } from '../../data-access/student-orders.models';
import { CatalogOfferComponent } from '../../ui/catalog-offer/catalog-offer.component';
import { toShopOffer } from '../../ui/catalog-offer/shop-offer-view';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';
import { OfferDetailModalComponent } from '../../ui/offer-detail-modal/offer-detail-modal.component';
import { OfferPurchaseComponent } from '../../ui/offer-purchase/offer-purchase.component';
import { CancelOrderComponent } from '../../ui/cancel-order/cancel-order.component';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { DevGodModePanelComponent } from '../dev-god-mode-panel/dev-god-mode-panel.component';

/**
 * Purchase flow of the storefront. Only one purchase runs at a time: from the
 * request (`processing`) until its order reaches a final status (`accepted` is
 * still running, see `purchase()`).
 */
export type PurchaseState =
  | { readonly status: 'idle' }
  | { readonly status: 'processing'; readonly offerId: number }
  | { readonly status: 'completed'; readonly offerId: number; readonly event: OrderStatusEvent }
  | {
      readonly status: 'failed';
      readonly offerId: number;
      readonly message: string;
      readonly problem?: ReturnType<typeof marketProblemOf>;
    }
  | {
      readonly status: 'accepted';
      readonly offerId: number;
      readonly order: CreateOrderResponse;
    };

/** What the purchase confirmation of one offer shows. */
export interface PurchaseView {
  readonly processing: boolean;
  readonly disabled: boolean;
  readonly errorMessage: string | null;
  /** How the finished order ended, while the dialog shows its result step. */
  readonly outcome: PurchaseOutcome | null;
}

const ALL_TYPES = 'ALL';
const PAGE_SIZE = 6;
const NO_PAGE_SIZE_CHOICES: number[] = [];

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

/** Normalizes catalog text for case- and accent-insensitive matching. */
export function normalizeCatalogSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/n\u0303/gi, match => (match.startsWith('N') ? '\u00D1' : '\u00F1'))
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('es-AR');
}

/**
 * Student storefront of one course: the head with the wallet, a hero with the
 * search, the type filter and the view toggle, and the offers as cards or rows,
 * six per page. Filtering runs on the client over the whole catalog: the
 * summary, the pager and the affordability count all need every offer, not one
 * server page of a filtered request. Buying opens the purchase modal.
 */
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [
    RouterLink,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericSearchField,
    GenericSegmented,
    GenericSkeleton,
    GenericViewToggle,
    CatalogOfferComponent,
    CourseEnrollmentNoticeComponent,
    OfferDetailModalComponent,
    OfferPurchaseComponent,
    OrderStatusComponent,
    CancelOrderComponent,
    CourseMarketHeaderComponent,
    CourseClosedNoticeComponent,
    DevGodModePanelComponent,
  ],
  providers: [OrderTrackingService],
  template: `
    <section class="shop">
      @if (courseId(); as id) {
        <app-course-market-header
          [courseId]="id"
          [courseName]="courseName()"
          [showInventory]="showInventory()"
          [balance]="balance()"
        />
      }

      <div class="order-tracking-bar">
        <app-order-status [event]="tracking.event()" />
        @if (tracking.event(); as ev) {
          @if (isCancellableOrderStatus(ev.status) || cancelNotice()) {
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
        <section class="shop-hero tpi-card tpi-studs" aria-labelledby="shop-hero-title">
          <div class="hero-copy">
            <h2 id="shop-hero-title">{{ 'marketplace.catalog.heroTitle' | t }}</h2>
            <p>{{ 'marketplace.catalog.heroBody' | t }}</p>
            <generic-search-field
              class="search"
              [label]="'marketplace.catalog.searchLabel' | t"
              [placeholder]="'marketplace.catalog.searchPlaceholder' | t"
              [(value)]="searchQuery"
            />
          </div>
          <div class="hero-art" aria-hidden="true">
            <generic-item-icon kind="chest" [size]="96" />
          </div>
        </section>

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
          <div class="toolbar">
            <p class="summary" aria-live="polite">
              @if (summary(); as figures) {
                <b class="num">{{ figures.total }}</b>
                {{
                  (figures.total === 1
                    ? 'marketplace.catalog.rewardOne'
                    : 'marketplace.catalog.rewardMany'
                  ) | t
                }}
                @if (figures.affordable !== null) {
                  {{ 'marketplace.catalog.affordable' | t }}
                  <b class="num">{{ figures.affordable }}</b>
                }
              }
            </p>
            <generic-segmented
              class="types"
              [label]="'marketplace.catalog.typeLabel' | t"
              [options]="typeOptions()"
              [(value)]="typeFilter"
            />
            <generic-view-toggle
              class="view-toggle"
              [groupLabel]="'marketplace.catalog.viewLabel' | t"
              [(mode)]="view"
            />
          </div>

          @if (pageOffers().length === 0) {
            <generic-empty-state [description]="'marketplace.catalog.noMatch' | t">
              <generic-icon icon name="search" [size]="28" />
              <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                {{ 'marketplace.catalog.clear' | t }}
              </generic-button>
            </generic-empty-state>
          } @else {
            <div class="offers" [attr.data-view]="view()">
              @for (shopOffer of pageOffers(); track shopOffer.view.id) {
                <app-catalog-offer
                  mode="shop"
                  [offer]="shopOffer.view"
                  [view]="view()"
                  [soldOut]="shopOffer.soldOut"
                  [unavailable]="shopOffer.unavailable"
                  [lack]="shopOffer.lack"
                  [courseClosed]="courseClosed()"
                  (buy)="openPurchaseDialog(shopOffer.offer)"
                />
              }
            </div>

            @if (shownOffers().length > pageSize) {
              <generic-pagination
                [noun]="'marketplace.catalog.noun' | t"
                [total]="shownOffers().length"
                [pageSize]="pageSize"
                [pageSizeOptions]="noPageSizeChoices"
                [page]="page()"
                (pageChange)="requestedPage.set($event)"
              />
            }
          }
        }
      }
    </section>

    <app-offer-detail-modal
      [offer]="selectedOffer()"
      [balance]="balance()"
      [outcome]="selectedPurchase()?.view.outcome ?? null"
      [failed]="!!selectedPurchase()?.view.errorMessage"
      [(open)]="isDetailOpen"
    >
      @if (selectedPurchase(); as selected) {
        <div footer>
          <app-offer-purchase
            [processing]="selected.view.processing"
            [disabled]="selected.view.disabled"
            [errorMessage]="selected.view.errorMessage"
            [price]="selected.offer.coinPrice"
            [outcome]="selected.view.outcome"
            (cancelled)="isDetailOpen.set(false)"
            (done)="isDetailOpen.set(false)"
            (purchase)="purchase(selected.offer)"
          />
          @if (purchaseProblem(); as problem) {
            <div class="purchase-problem" role="alert">
              @if (problem.detail) {
                <p>{{ problem.detail }}</p>
              }
              @if (problem.errors.length) {
                <ul [attr.aria-label]="'marketplace.purchases.validationErrors' | t">
                  @for (error of problem.errors; track $index) {
                    <li>{{ error.field }}: {{ error.message }}</li>
                  }
                </ul>
              }
            </div>
          }
        </div>
      }
    </app-offer-detail-modal>

    <app-dev-god-mode-panel [courseId]="courseId()" />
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
  private readonly accounting = inject(AccountingService).userAccounting;

  /**
   * Keys kept for a safe retry, one per course and offer: buying another offer, or
   * the same offer in another course, never overwrites nor reuses them.
   */
  private readonly intents = new PurchaseIntentRegistry();
  private activeRequest: symbol | null = null;

  readonly courseId = input<string>();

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
  readonly balance = computed(() => courseBalance(this.accounting, this.courseId()));

  readonly typeOptions = computed((): GenericSegmentedOption[] => {
    this.i18n.lang();
    return TYPE_VALUES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.catalog.types.${value}`),
    }));
  });
  readonly pageSize = PAGE_SIZE;
  readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;

  /** One card skeleton per offer of the first page while the vitrina opens. */
  protected readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  /** `ALL` or an item type; a plain string because the segmented control binds one. */
  readonly typeFilter = perCourseState<string>(this.courseId, ALL_TYPES);
  readonly searchQuery = perCourseState(this.courseId, '');
  readonly view = signal<ViewMode>('cards');

  readonly catalog = this.marketplace.catalog(this.courseId);
  readonly offers = computed(() => this.catalog.value() ?? []);

  /** Offers left by the type filter and the search (name, description and effect). */
  readonly shownOffers = computed(() => {
    const type = this.typeFilter();
    const query = normalizeCatalogSearch(this.searchQuery());
    return this.offers().filter(
      offer =>
        isMarketplaceOfferPublished(offer) &&
        (type === ALL_TYPES || offer.itemType === type) &&
        (!query ||
          [offer.name, offer.description, offer.configuration?.effectSummary].some(field =>
            normalizeCatalogSearch(field ?? '').includes(query),
          )),
    );
  });

  /** Total of shown offers and how many the balance reaches (`null` when it is unknown). */
  readonly summary = computed(() => {
    const shown = this.shownOffers();
    if (shown.length === 0) {
      return null;
    }
    const balance = this.balance();
    return {
      total: shown.length,
      affordable:
        typeof balance === 'number'
          ? shown.filter(offer => isMarketplaceOfferAvailable(offer) && offer.coinPrice <= balance)
              .length
          : null,
    };
  });

  /** Page the user asked for; the first one again whenever the course, type or search changes. */
  readonly requestedPage = linkedSignal({
    source: () => `${this.courseId()}|${this.typeFilter()}|${this.searchQuery()}`,
    computation: () => 0,
  });

  /** The page shown: the requested one, pulled back when the list shrinks below it. */
  readonly page = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.shownOffers().length / PAGE_SIZE) - 1);
    return Math.min(this.requestedPage(), lastPage);
  });

  readonly pageOffers = computed(() => {
    const start = this.page() * PAGE_SIZE;
    const balance = this.balance();
    this.i18n.lang();
    return this.shownOffers()
      .slice(start, start + PAGE_SIZE)
      .map(offer => toShopOffer(this.i18n, offer, balance));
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

  readonly selectedOffer = perCourseState<MarketplaceOffer | null>(this.courseId, null);
  readonly isDetailOpen = perCourseState(this.courseId, false);
  /**
   * Purchase flow, reset when the course changes. Its failures are shown inside the
   * offer modal, where the student confirmed, and are not routed to `actionError`:
   * the page-level notice would sit behind the modal and repeat the same alert.
   */
  readonly purchaseState = perCourseState<PurchaseState>(this.courseId, { status: 'idle' });
  /** True while a purchase is running: every other purchase stays blocked. */
  private readonly isPurchaseRunning = computed(() => isRunning(this.purchaseState()));
  /** Server problem details of the failed purchase of the offer open in the modal. */
  readonly purchaseProblem = computed(() => {
    const state = this.purchaseState();
    return state.status === 'failed' && state.offerId === this.selectedOffer()?.id
      ? state.problem
      : undefined;
  });
  /**
   * Offer open in the modal with its purchase view, or `null`. Derived here so the
   * modal's `@if` keeps the `[footer]` wrapper as its only root node, which
   * content projection into the `[footer]` slot requires (NG8011). It is `null` while
   * the modal is closed, so the purchase actions (and their `Enter` shortcut, which
   * listens on the document) only exist while the dialog is open.
   */
  readonly selectedPurchase = computed(() => {
    const offer = this.selectedOffer();
    if (!offer || !this.isDetailOpen()) {
      return null;
    }
    this.i18n.lang();
    return { offer, view: this.purchaseViewFor(offer) };
  });

  readonly isCancellingOrder = signal(false);
  readonly cancelNotice = signal<string | null>(null);
  protected readonly isCancellableOrderStatus = isCancellableOrderStatus;

  constructor() {
    effect(() => {
      this.courseId();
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
        // The dialog stays open and turns into its result step (success or why it failed).
        this.purchaseState.set({ status: 'completed', offerId: state.offerId, event });
        this.catalog.reload();
        if (event.status === 'CONFIRMED' || event.status === 'SETTLED_UNCREDITED') {
          this.accounting.reload();
        }
      }
    });
  }

  clearFilters(): void {
    this.typeFilter.set(ALL_TYPES);
    this.searchQuery.set('');
  }

  openPurchaseDialog(offer: MarketplaceOffer): void {
    this.dismissFinishedPurchase(offer);
    this.selectedOffer.set(offer);
    this.isDetailOpen.set(true);
  }

  /** Derives the purchase confirmation of `offer` from the single purchase state. */
  purchaseViewFor(offer: MarketplaceOffer): PurchaseView {
    const state = this.purchaseState();
    const isThisOffer = state.status !== 'idle' && state.offerId === offer.id;
    const running = isRunning(state);
    return {
      processing: running && isThisOffer,
      disabled:
        this.courseClosed() || !isMarketplaceOfferAvailable(offer) || (running && !isThisOffer),
      errorMessage: state.status === 'failed' && isThisOffer ? state.message : null,
      outcome:
        state.status === 'completed' && isThisOffer
          ? describePurchaseOutcome(this.i18n, state.event, offer.name)
          : null,
    };
  }

  /** Requests the order for `offer`, reusing the idempotency key only for a safe retry. */
  purchase(offer: MarketplaceOffer): void {
    if (
      this.isPurchaseRunning() ||
      this.courseClosed() ||
      !isMarketplaceOfferAvailable(offer) ||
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
          this.settlePurchase(offer.id, { status: 'accepted', offerId: offer.id, order });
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
            problem: marketProblemOf(error),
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
          this.accounting.reload();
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

  /**
   * Side effect of opening an offer: a failed purchase of a DIFFERENT offer is
   * dismissed, so its message never follows the student around. Reopening the
   * same offer keeps the failure visible next to its retry. A finished order is
   * always dismissed: its result step was already shown, so the dialog starts over.
   */
  private dismissFinishedPurchase(offer: MarketplaceOffer): void {
    const state = this.purchaseState();
    if (state.status === 'completed' || (state.status === 'failed' && state.offerId !== offer.id)) {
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
