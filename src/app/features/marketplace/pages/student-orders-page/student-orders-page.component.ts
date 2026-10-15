import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { marketErrorMessage, marketProblemOf } from '../../data-access/market-api-error';
import { OrderStatusEvent } from '../../data-access/order-status.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { StudentOrder, toOrderStatusEvent } from '../../data-access/student-orders.models';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';

/** Gateway identity scopes all queries to the authenticated student's own orders. */
// ui-review: the purchase history is a chronological list; a cards/list toggle adds nothing.
@Component({
  selector: 'app-student-orders-page',
  standalone: true,
  imports: [
    TPipe,
    DatePipe,
    DecimalPipe,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    CourseMarketHeaderComponent,
    OrderStatusComponent,
  ],
  template: `
    <section class="history-shell">
      <app-course-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showHistory()"
      />
      <header>
        <h2>{{ 'marketplace.purchases.title' | t }}</h2>
        <p>{{ 'marketplace.purchases.subtitle' | t }}</p>
      </header>
      <div aria-live="polite" [attr.aria-busy]="history.isLoading()">
        @if (!showHistory() || forbidden()) {
          <generic-empty-state
            [title]="'marketplace.purchases.unavailableTitle' | t"
            [description]="'marketplace.purchases.unavailableDescription' | t"
          />
        } @else if (history.isLoading()) {
          <div class="loading" aria-hidden="true">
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
        } @else if (!orders().length) {
          <generic-empty-state
            [title]="'marketplace.purchases.emptyTitle' | t"
            [description]="'marketplace.purchases.emptyDescription' | t"
          >
            <a
              genericButton
              action
              variant="gold"
              size="sm"
              [routerLink]="['/marketplace/course', courseId()]"
            >
              {{ 'marketplace.purchases.storefront' | t }}
            </a>
          </generic-empty-state>
        } @else {
          <ol class="orders" [attr.aria-label]="'marketplace.purchases.listLabel' | t">
            @for (order of orders(); track order.orderId) {
              <li>
                <generic-card>
                  <div class="purchase-heading">
                    <h3>{{ order.customName || ('marketplace.purchases.reward' | t) }}</h3>
                    <span>
                      {{ order.coinPrice | number: '1.0-2' }}
                      {{ 'marketplace.purchases.coins' | t }}
                    </span>
                  </div>
                  <p>
                    {{ 'marketplace.purchases.purchase' | t }} #{{ order.orderId }} ·
                    {{ order.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                  </p>
                  <app-order-status [event]="eventFor(order)" />
                </generic-card>
              </li>
            }
          </ol>
        }
      </div>
      @if (showHistory() && !forbidden() && total() > pageSize()) {
        <generic-pagination
          noun="compras"
          [page]="page() - 1"
          [pageSize]="pageSize()"
          [pageSizeOptions]="[]"
          [total]="total()"
          (pageChange)="page.set($event + 1)"
        />
      }
    </section>
  `,
  styleUrl: './student-orders-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentOrdersPageComponent {
  /** Card skeletons shown while the first page of purchases loads. */
  protected readonly loadingPlaceholders = [0, 1, 2];

  private readonly i18n = inject(I18nPort);
  private readonly queries = inject(StudentOrdersService);
  private readonly context = inject(CourseMarketContextService);
  readonly courseId = input.required<string>();
  readonly showHistory = this.context.canSeeOwnInventory;
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly page = linkedSignal({ source: this.courseId, computation: () => 1 });
  readonly queryCourseId = computed(() => (this.showHistory() ? this.courseId() : undefined));
  readonly history = this.queries.history(this.queryCourseId, this.page);
  readonly orders = computed(() =>
    this.history.error() ? [] : (this.history.value()?.content ?? []),
  );
  readonly totalPages = computed(() =>
    this.history.error() ? this.page() : Math.max(1, this.history.value()?.page.totalPages ?? 1),
  );
  readonly total = computed(() => this.history.value()?.page.totalElements ?? 0);
  readonly pageSize = computed(() => this.history.value()?.page.size ?? 10);
  readonly forbidden = computed(() => {
    const status = marketProblemOf(this.history.error())?.status;
    return status === 403 || status === 404;
  });
  private readonly retryFallback = this.i18n.translate('marketplace.purchases.tryLater');
  readonly errorMessage = computed(() =>
    marketErrorMessage(this.i18n, this.history.error(), this.retryFallback()),
  );
  eventFor(order: StudentOrder): OrderStatusEvent {
    return toOrderStatusEvent(order, this.courseId());
  }
  previousPage(): void {
    if (this.page() > 1 && !this.history.isLoading()) this.page.update(page => page - 1);
  }
  nextPage(): void {
    if (this.page() < this.totalPages() && !this.history.isLoading())
      this.page.update(page => page + 1);
  }
}
