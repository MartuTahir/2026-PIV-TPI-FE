import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MARKET_FIXED_VIEWPORT_QUERY } from '../../../../core/layout/market-viewport.constants';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericItemIcon,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSearchField,
  GenericSkeleton,
} from '@2026-p4-fe/ui';
import type { ItemKind } from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../core/format';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { marketErrorMessage, marketProblemOf } from '../../data-access/market-api-error';
import { cancelOrderErrorMessage } from '../../data-access/orders.errors';
import { ItemIcon, itemIconOf } from '../../data-access/item-icon';
import { OrdersService } from '../../data-access/orders.service';
import {
  OrderStatus,
  OrderStatusEvent,
  isCancellableOrderStatus,
  isFinalOrderStatus,
} from '../../data-access/order-status.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { StudentOrder, toOrderStatusEvent } from '../../data-access/student-orders.models';
import type { MarketplaceItemType } from '../../data-access/marketplace.models';
import { CancelOrderComponent } from '../../ui/cancel-order/cancel-order.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

type OrderBucket = 'CONFIRMED' | 'PROCESSING' | 'FAILED';
type StatusFilter = 'ALL' | OrderBucket;
const FILTERS: readonly StatusFilter[] = ['ALL', 'CONFIRMED', 'PROCESSING', 'FAILED'];

/** Height of a purchase row, the gap between rows and the pager's room under them. */
const ROW_HEIGHT = 68;
const GAP = 8;
const PAGER_SPACE = 56;

/** Rows per page while the area is not measured (small screens, no layout yet). */
const FALLBACK_PAGE_SIZE = 10;

const ORDER_ITEM_KINDS: Record<MarketplaceItemType, ItemKind> = {
  SHIELD: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  LIFE: 'heart',
};

/** The student's purchase, with its status already read as the filters group it. */
interface OrderRow {
  readonly order: StudentOrder;
  readonly event: OrderStatusEvent;
  readonly bucket: OrderBucket;
  /** The icon copied from the offer when buying; shape 1 and `default` when the order has none. */
  readonly icon: ItemIcon;
  /** A failed purchase can be tried again, except one charged without delivery (never repeat it). */
  readonly canBuyAgain: boolean;
}

/** Gateway identity scopes all queries to the authenticated student's own orders. */
// ui-review: the purchase history is a chronological list; a cards/list toggle adds nothing.
@Component({
  selector: 'app-student-orders-page',
  host: { 'data-market-viewport': '' },
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    TPipe,
    AppDateTimePipe,
    DecimalPipe,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericItemIcon,
    GenericPagination,
    GenericRadioGroup,
    GenericSearchField,
    GenericSkeleton,
    CancelOrderComponent,
    MarketHeaderComponent,
    OrderStatusComponent,
  ],
  template: `
    <section class="orders-page">
      <app-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showHistory()"
      />

      @if (!showHistory() || forbidden()) {
        <generic-empty-state
          [title]="'marketplace.purchases.unavailableTitle' | t"
          [description]="'marketplace.purchases.unavailableDescription' | t"
        />
      } @else {
        <div class="body">
          <aside class="side" [attr.aria-label]="'marketplace.orders.statusLabel' | t">
            <generic-radio-group
              name="orders-status"
              [label]="'marketplace.orders.statusLabel' | t"
              [options]="statusOptions()"
              [value]="status()"
              (valueChange)="setStatus($event)"
            />
          </aside>

          <section class="results" aria-labelledby="orders-count">
            <generic-card class="toolbar-card" padding="sm">
              <div class="toolbar">
                <dl class="summary" [attr.aria-label]="'marketplace.orders.summary' | t">
                  @if (spent(); as amount) {
                    <div>
                      <dt>{{ 'marketplace.orders.spent' | t }}</dt>
                      <dd class="spent">
                        <generic-item-icon kind="coin" [size]="22" />
                        <span class="tpi-num">{{ amount.total | number: '1.0-2' }}</span>
                      </dd>
                    </div>
                  }
                  <div>
                    <dt>{{ 'marketplace.orders.count' | t }}</dt>
                    <dd class="tpi-num">{{ total() }}</dd>
                  </div>
                </dl>
                <generic-search-field
                  class="search"
                  size="lg"
                  [label]="'marketplace.orders.searchLabel' | t"
                  [placeholder]="'marketplace.orders.searchPlaceholder' | t"
                  [clearLabel]="'marketplace.catalog.store.clearSearch' | t"
                  [value]="query()"
                  (valueChange)="setQuery($event)"
                />
              </div>
            </generic-card>
            <p id="orders-count" class="tpi-sr-only" role="status">
              {{ 'marketplace.orders.results' | t: { n: shown().length } }}
            </p>
            @for (notice of cancelNoticeList(); track notice.orderId) {
              <p class="cancel-notice" role="status">
                {{ notice.name || ('marketplace.purchases.reward' | t) }}: {{ notice.message }}
              </p>
            }

            <!-- Measured: the rows that fit, then the pager pinned to the foot. -->
            <div #area class="area" aria-live="polite" [attr.aria-busy]="history.isLoading()">
              @if (history.isLoading() && !history.hasValue()) {
                <div class="rows" aria-hidden="true">
                  @for (placeholder of loadingPlaceholders; track placeholder) {
                    <generic-skeleton variant="card" />
                  }
                </div>
                <p class="tpi-sr-only">{{ 'marketplace.purchases.loading' | t }}</p>
              } @else if (history.error()) {
                <generic-empty-state
                  [title]="'marketplace.purchases.errorTitle' | t"
                  [description]="errorMessage()"
                >
                  <generic-button action variant="ghost" size="sm" (click)="history.reload()">
                    {{ 'marketplace.purchases.retry' | t }}
                  </generic-button>
                </generic-empty-state>
              } @else if (!rows().length) {
                <generic-empty-state
                  [title]="'marketplace.purchases.emptyTitle' | t"
                  [description]="'marketplace.purchases.emptyDescription' | t"
                >
                  <a
                    genericButton
                    action
                    variant="gold"
                    size="sm"
                    [routerLink]="['/marketplace/course', courseId(), 'catalog']"
                  >
                    {{ 'marketplace.purchases.storefront' | t }}
                  </a>
                </generic-empty-state>
              } @else {
                @if (shown().length) {
                  <ol class="rows" [attr.aria-label]="'marketplace.purchases.listLabel' | t">
                    @for (row of shown(); track row.order.orderId) {
                      <li class="tpi-card row">
                        <div class="item">
                          <generic-item-icon
                            [kind]="itemKind(row.order)"
                            [tier]="row.icon.shape"
                            [variant]="row.icon.variant"
                            [size]="40"
                          />
                          <div class="item-text">
                            <span class="name">
                              {{ row.order.customName || ('marketplace.purchases.reward' | t) }}
                            </span>
                            <span class="muted">
                              {{ row.order.createdAt | appDateTime }}
                            </span>
                          </div>
                        </div>
                        <span class="price">
                          <generic-item-icon kind="coin" [size]="18" />
                          <span class="tpi-num">{{ row.order.coinPrice | number: '1.0-2' }}</span>
                        </span>
                        <div class="status">
                          <app-order-status [event]="row.event" [compact]="true" />
                        </div>
                        <div class="actions">
                          @if (row.canBuyAgain) {
                            <a
                              genericButton
                              variant="secondary"
                              size="sm"
                              [routerLink]="['/marketplace/course', courseId(), 'catalog']"
                            >
                              {{ 'marketplace.orders.buyAgain' | t }}
                            </a>
                          } @else if (isCancellable(row.order.status)) {
                            <app-cancel-order
                              [orderId]="row.order.orderId"
                              [cancellable]="true"
                              [cancelling]="isCancelling(row.order.orderId)"
                              (cancelConfirmed)="onCancelOrder($event)"
                            />
                          }
                        </div>
                      </li>
                    }
                  </ol>
                } @else {
                  <generic-empty-state
                    [title]="'marketplace.orders.noResults' | t"
                    [description]="'marketplace.orders.noResultsHint' | t"
                  />
                }
                @if (total() > pageSize()) {
                  <generic-pagination
                    appAnnouncePagination
                    [page]="page()"
                    [pageSize]="pageSize()"
                    [pageSizeOptions]="noPageSizeChoices"
                    [total]="total()"
                    [noun]="'marketplace.orders.noun' | t"
                    [showingLabel]="'common.pagination.showing' | t"
                    [ofLabel]="'common.pagination.of' | t"
                    [pageSizeLabel]="'common.pagination.pageSize' | t"
                    [navLabel]="'common.pagination.nav' | t"
                    [previousLabel]="'common.pagination.previous' | t"
                    [nextLabel]="'common.pagination.next' | t"
                    [pageLabel]="'common.pagination.page' | t"
                    (pageChange)="page.set($event)"
                  />
                }
              }
            </div>
          </section>
        </div>
      }
    </section>
  `,
  styleUrl: './student-orders-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentOrdersPageComponent {
  /** Card skeletons shown while the purchases load. */
  protected readonly loadingPlaceholders = [0, 1, 2];
  protected readonly noPageSizeChoices: number[] = [];

  private readonly i18n = inject(I18nPort);
  private readonly queries = inject(StudentOrdersService);
  private readonly marketplace = inject(MarketplaceService);
  private readonly ordersService = inject(OrdersService);
  private readonly context = inject(CourseMarketContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  private readonly areaHeight = signal(0);

  readonly courseId = input.required<string>();
  readonly showHistory = this.context.canSeeOwnInventory;
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly query = linkedSignal({ source: this.courseId, computation: () => '' });
  readonly status = linkedSignal({ source: this.courseId, computation: () => 'ALL' });
  readonly pageSize = computed(() => {
    const height = this.areaHeight();
    return height > 0
      ? Math.max(1, Math.floor((height - PAGER_SPACE + GAP) / (ROW_HEIGHT + GAP)))
      : FALLBACK_PAGE_SIZE;
  });
  /** Zero-based page asked to Market; a new course or page size starts over at the first one. */
  readonly page = linkedSignal({
    source: () => ({ courseId: this.courseId(), pageSize: this.pageSize() }),
    computation: () => 0,
  });
  readonly queryCourseId = computed(() => (this.showHistory() ? this.courseId() : undefined));
  readonly history = this.queries.history(
    this.queryCourseId,
    computed(() => this.page() + 1),
    this.pageSize,
  );
  readonly rows = computed((): readonly OrderRow[] => {
    return (valueOr(this.history, undefined)?.content ?? []).map(order => {
      const event = toOrderStatusEvent(order, this.courseId());
      const bucket = bucketOf(event.status);
      return {
        order,
        event,
        bucket,
        icon: itemIconOf(order.itemType, order),
        canBuyAgain: bucket === 'FAILED' && event.status !== 'SETTLED_UNCREDITED',
      };
    });
  });
  /** Old API responses omit itemType; look up active offers only for those history pages. */
  readonly iconCatalogCourseId = computed(() =>
    this.rows().some(({ order }) => !order.itemType) ? this.queryCourseId() : undefined,
  );
  readonly iconCatalog = this.marketplace.allOffers(this.iconCatalogCourseId);
  readonly offerKindsById = computed(
    () =>
      new Map(
        (valueOr(this.iconCatalog, undefined) ?? []).map(offer => [
          offer.id,
          ORDER_ITEM_KINDS[offer.itemType],
        ]),
      ),
  );
  /** Server total of purchases in the course (not only the loaded ones). */
  readonly total = computed(() => valueOr(this.history, undefined)?.page.totalElements ?? 0);
  /** True when every purchase of the course is loaded, so counts and totals are not partial. */
  private readonly complete = computed(
    () => this.history.hasValue() && this.total() <= this.rows().length,
  );
  /** Coins taken: confirmed purchases only (a charged-but-uncredited one is confirmed too). */
  readonly spent = computed(() =>
    this.complete()
      ? {
          total: this.rows()
            .filter(
              ({ event }) => event.status === 'CONFIRMED' || event.status === 'SETTLED_UNCREDITED',
            )
            .reduce((sum, { order }) => sum + order.coinPrice, 0),
        }
      : null,
  );

  /**
   * Market has no status filter or search, so these only narrow the page on screen.
   * ponytail: the filters do not look at other pages; add them to the Market query to lift it.
   */
  readonly shown = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.rows().filter(
      ({ order, bucket }) =>
        (this.status() === 'ALL' || bucket === this.status()) &&
        (query === '' || (order.customName ?? '').toLowerCase().includes(query)),
    );
  });

  /** The item type is part of the order summary; keep the neutral icon for legacy rows. */
  itemKind(order: StudentOrder): ItemKind {
    const itemType = order.itemType;
    return itemType
      ? ORDER_ITEM_KINDS[itemType]
      : (this.offerKindsById().get(order.offerId) ?? 'trophy');
  }

  readonly statusOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    const complete = this.complete();
    return FILTERS.map(value => {
      const label = this.i18n.t(`marketplace.orders.status.${value}`);
      const count = this.rows().filter(row => value === 'ALL' || row.bucket === value).length;
      return {
        value,
        label: complete ? `${label} (${count})` : label,
        description: this.i18n.t(`marketplace.orders.statusHint.${value}`),
      };
    });
  });

  readonly forbidden = computed(() => {
    const status = marketProblemOf(this.history.error())?.status;
    return status === 403 || status === 404;
  });
  private readonly retryFallback = this.i18n.translate('marketplace.purchases.tryLater');
  readonly errorMessage = computed(() =>
    marketErrorMessage(this.i18n, this.history.error(), this.retryFallback()),
  );

  readonly cancellingOrderIds = signal<ReadonlySet<string | number>>(new Set());
  readonly cancelNotices = signal<ReadonlyMap<string | number, string>>(new Map());
  /** Each notice names the purchased item, never the technical order id. */
  readonly cancelNoticeList = computed(() =>
    [...this.cancelNotices()].map(([orderId, message]) => ({
      orderId,
      message,
      name: this.rows().find(({ order }) => String(order.orderId) === String(orderId))?.order
        .customName,
    })),
  );

  constructor() {
    effect(onCleanup => {
      const element = this.area()?.nativeElement;
      if (!element || typeof ResizeObserver === 'undefined' || typeof matchMedia === 'undefined')
        return;
      const observer = new ResizeObserver(([entry]) =>
        this.areaHeight.set(
          matchMedia(MARKET_FIXED_VIEWPORT_QUERY).matches ? entry.contentRect.height : 0,
        ),
      );
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  setQuery(query: string): void {
    this.query.set(query);
  }

  setStatus(status: string | undefined): void {
    this.status.set((status as StatusFilter | undefined) ?? 'ALL');
  }

  isCancellable(status: OrderStatus): boolean {
    return isCancellableOrderStatus(status);
  }

  isCancelling(orderId: string | number): boolean {
    return this.cancellingOrderIds().has(orderId);
  }

  onCancelOrder(orderId: string | number): void {
    if (this.isCancelling(orderId)) return;
    this.cancellingOrderIds.update(ids => new Set(ids).add(orderId));
    this.cancelNotices.update(notices => {
      const next = new Map(notices);
      next.delete(orderId);
      return next;
    });

    this.ordersService
      .cancelOrder(orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.cancellingOrderIds.update(ids => {
            const next = new Set(ids);
            next.delete(orderId);
            return next;
          });
          this.history.reload();
        },
        error: (error: unknown) => {
          this.cancellingOrderIds.update(ids => {
            const next = new Set(ids);
            next.delete(orderId);
            return next;
          });
          const message = cancelOrderErrorMessage(this.i18n, error);
          this.cancelNotices.update(notices => new Map(notices).set(orderId, message));
        },
      });
  }
}

/** Confirmed, still in progress, or failed (rejected, cancelled, expired or charged without item). */
function bucketOf(status: OrderStatus): OrderBucket {
  if (status === 'CONFIRMED') return 'CONFIRMED';
  return isFinalOrderStatus(status) ? 'FAILED' : 'PROCESSING';
}
