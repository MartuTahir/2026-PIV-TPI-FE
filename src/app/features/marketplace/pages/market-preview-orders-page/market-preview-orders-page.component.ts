import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericItemIcon,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSearchField,
  GenericStatusIcon,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  PREVIEW_COURSES,
  PREVIEW_ORDERS,
  PreviewOrder,
} from '../../data-access/market-preview.models';
import { isFinalOrderStatus } from '../../data-access/order-status.models';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';
import { describeOrderStatus } from '../../data-access/order-status.text';

type StatusFilter = 'ALL' | 'CONFIRMED' | 'PROCESSING' | 'FAILED';
const FILTERS: readonly StatusFilter[] = ['ALL', 'CONFIRMED', 'PROCESSING', 'FAILED'];

/** Height of a purchase row, the gap between rows and the pager's room under them. */
const ROW_HEIGHT = 68;
const GAP = 8;
const PAGER_SPACE = 56;

/**
 * Development mock of "Mis compras" in the market's layout: a summary and the status filter on
 * the left, the purchases as compact rows on the right, paged to what fits so nothing scrolls.
 * Statuses read through the real `describeOrderStatus`.
 */
@Component({
  selector: 'app-market-preview-orders-page',
  imports: [
    DatePipe,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericItemIcon,
    GenericPagination,
    GenericRadioGroup,
    GenericSearchField,
    GenericStatusIcon,
    MarketPreviewHeaderComponent,
    RouterLink,
    TPipe,
  ],
  template: `
    <div class="orders-page">
      <app-market-preview-header [courseId]="courseId()" section="orders" [balance]="balance()" />

      <div class="body">
        <aside class="side" [attr.aria-label]="'marketplace.preview.orders.statusLabel' | t">
          <generic-radio-group
            name="orders-status"
            [label]="'marketplace.preview.orders.statusLabel' | t"
            [options]="statusOptions()"
            [value]="status()"
            (valueChange)="setStatus($event)"
          />
        </aside>

        <section class="results" aria-labelledby="orders-count">
          <generic-card class="toolbar-card" padding="sm">
            <div class="toolbar">
              <dl class="summary" [attr.aria-label]="'marketplace.preview.orders.summary' | t">
                <div>
                  <dt>{{ 'marketplace.preview.orders.spent' | t }}</dt>
                  <dd class="spent">
                    <generic-item-icon kind="coin" [size]="22" />
                    <span class="tpi-num">{{ spent() }}</span>
                  </dd>
                </div>
                <div>
                  <dt>{{ 'marketplace.preview.orders.count' | t }}</dt>
                  <dd class="tpi-num">{{ orders.length }}</dd>
                </div>
              </dl>
              <generic-search-field
                class="search"
                size="lg"
                [label]="'marketplace.preview.orders.searchLabel' | t"
                [placeholder]="'marketplace.preview.orders.searchPlaceholder' | t"
                [clearLabel]="'marketplace.preview.store.clearSearch' | t"
                [value]="query()"
                (valueChange)="setQuery($event)"
              />
            </div>
          </generic-card>
          <p id="orders-count" class="tpi-sr-only" role="status">
            {{ 'marketplace.preview.orders.results' | t: { n: shown().length } }}
          </p>

          <!-- Measured: the rows that fit, then the pager pinned to the foot. -->
          <div #area class="area">
            <ol class="rows">
              @for (row of pageRows(); track row.order.id) {
                <li class="tpi-card row">
                  <div class="item">
                    <generic-item-icon [kind]="row.order.kind" [size]="40" />
                    <div class="item-text">
                      <span class="name">{{ row.order.name }}</span>
                      <span class="muted">
                        {{ 'marketplace.purchases.purchase' | t }} #{{ row.order.id }} ·
                        {{ row.date | date: 'dd/MM/yyyy HH:mm' }}
                      </span>
                    </div>
                  </div>
                  <span class="price">
                    <generic-item-icon kind="coin" [size]="18" />
                    <span class="tpi-num">{{ row.order.price }}</span>
                  </span>
                  <div class="status">
                    <span [class]="'status-label tone-' + row.view.calloutTone">
                      <generic-status-icon [tone]="row.view.calloutTone" [size]="20" />
                      {{ row.view.label }}
                    </span>
                    @if (row.order.status !== 'CONFIRMED') {
                      <span class="muted detail" [title]="row.view.detail">
                        {{ row.view.detail }}
                      </span>
                    }
                  </div>
                  <div class="actions">
                    @if (row.failed) {
                      <a
                        genericButton
                        variant="secondary"
                        size="sm"
                        [routerLink]="['/market-preview/shop', courseId()]"
                      >
                        {{ 'marketplace.preview.orders.buyAgain' | t }}
                      </a>
                    }
                  </div>
                </li>
              } @empty {
                <generic-empty-state
                  [title]="'marketplace.preview.orders.noResults' | t"
                  [description]="'marketplace.preview.orders.noResultsHint' | t"
                />
              }
            </ol>
            @if (shown().length > pageSize()) {
              <generic-pagination
                [page]="currentPage()"
                [pageSize]="pageSize()"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="shown().length"
                [noun]="'marketplace.preview.orders.noun' | t"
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
          </div>
        </section>
      </div>
    </div>
  `,
  styleUrl: './market-preview-orders-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewOrdersPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  private readonly areaHeight = signal(0);

  /** Route param: the course whose purchases these are. */
  readonly courseId = input<string>(PREVIEW_COURSES[0].id);

  protected readonly orders = PREVIEW_ORDERS;
  protected readonly noPageSizeChoices: number[] = [];
  protected readonly query = signal('');
  protected readonly status = signal<StatusFilter>('ALL');
  protected readonly page = signal(0);

  protected readonly balance = computed(
    () =>
      (PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0]).balance,
  );
  /** Coins actually spent: only confirmed purchases took them. */
  protected readonly spent = computed(() =>
    this.orders.filter(order => order.status === 'CONFIRMED').reduce((sum, o) => sum + o.price, 0),
  );

  protected readonly shown = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.orders.filter(
      order =>
        matches(order, this.status()) &&
        (query === '' || `${order.name} ${order.id}`.toLowerCase().includes(query)),
    );
  });

  protected readonly pageSize = computed(() =>
    Math.max(1, Math.floor((this.areaHeight() - PAGER_SPACE + GAP) / (ROW_HEIGHT + GAP))),
  );
  protected readonly currentPage = computed(() =>
    Math.min(this.page(), Math.max(0, Math.ceil(this.shown().length / this.pageSize()) - 1)),
  );
  protected readonly pageRows = computed(() => {
    const start = this.currentPage() * this.pageSize();
    return this.shown()
      .slice(start, start + this.pageSize())
      .map(order => ({
        order,
        date: new Date(Date.now() - order.daysAgo * 86_400_000),
        failed: matches(order, 'FAILED'),
        view: describeOrderStatus({
          orderId: String(order.id),
          courseId: this.courseId(),
          offerId: 0,
          status: order.status,
          createdAt: '',
          reason: order.status === 'REJECTED_INSUFFICIENT_FUNDS' ? 'INSUFFICIENT_FUNDS' : undefined,
        }),
      }));
  });

  protected readonly statusOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return FILTERS.map(value => ({
      value,
      label: `${this.i18n.t(`marketplace.preview.orders.status.${value}`)} (${
        this.orders.filter(order => matches(order, value)).length
      })`,
      description: this.i18n.t(`marketplace.preview.orders.statusHint.${value}`),
    }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.area()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) =>
        this.areaHeight.set(entry.contentRect.height),
      );
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    this.page.set(0);
  }

  protected setStatus(status: string | undefined): void {
    this.status.set((status as StatusFilter | undefined) ?? 'ALL');
    this.page.set(0);
  }
}

/** Confirmed, still in progress, or failed (rejected, cancelled or expired). */
function matches(order: PreviewOrder, filter: StatusFilter): boolean {
  switch (filter) {
    case 'ALL':
      return true;
    case 'CONFIRMED':
      return order.status === 'CONFIRMED';
    case 'PROCESSING':
      return !isFinalOrderStatus(order.status);
    case 'FAILED':
      return isFinalOrderStatus(order.status) && order.status !== 'CONFIRMED';
  }
}
