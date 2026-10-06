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

import { GenericButton, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { marketErrorMessage, marketProblemOf } from '../../data-access/market-api-error';
import { OrderStatusEvent } from '../../data-access/order-status.models';
import { StudentOrdersService } from '../../data-access/student-orders.service';
import { StudentOrder, toOrderStatusEvent } from '../../data-access/student-orders.models';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';
import { OrderStatusComponent } from '../../ui/order-status/order-status.component';

/** Gateway identity scopes all queries to the authenticated student's own orders. */
@Component({
  selector: 'app-student-orders-page',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    GenericButton,
    GenericEmptyState,
    GenericSpinner,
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
        <p class="kicker">Mercado del curso</p>
        <h1>Mis compras</h1>
        <p>Consultá tus compras y el estado de cada entrega.</p>
      </header>
      <div aria-live="polite" [attr.aria-busy]="history.isLoading()">
        @if (!showHistory() || forbidden()) {
          <generic-empty-state
            title="Historial no disponible"
            description="Solo podés consultar tus propias compras como alumno del curso."
          />
        } @else if (history.isLoading()) {
          <generic-spinner label="Cargando tus compras..." />
        } @else if (history.error()) {
          <generic-empty-state title="No pudimos cargar tus compras" [description]="errorMessage()">
            <generic-button action variant="ghost" size="sm" (click)="history.reload()">
              Reintentar
            </generic-button>
          </generic-empty-state>
        } @else if (!orders().length) {
          <generic-empty-state
            title="Todavía no hay compras en esta página"
            description="Las compras que hagas en este curso aparecen acá."
          >
            <generic-button
              action
              variant="gold"
              size="sm"
              [routerLink]="['/marketplace/course', courseId()]"
            >
              Ir a la vitrina
            </generic-button>
          </generic-empty-state>
        } @else {
          <ol class="orders" aria-label="Historial de compras">
            @for (order of orders(); track order.orderId) {
              <li>
                <div class="purchase-heading">
                  <h2>{{ order.customName || 'Recompensa del curso' }}</h2>
                  <span>{{ order.coinPrice | number: '1.0-2' }} monedas</span>
                </div>
                <p>
                  Compra #{{ order.orderId }} · {{ order.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                </p>
                <app-order-status [event]="eventFor(order)" />
              </li>
            }
          </ol>
        }
      </div>
      @if (showHistory() && !forbidden()) {
        <nav class="pagination" aria-label="Páginas de compras">
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="page() <= 1 || history.isLoading()"
            (click)="previousPage()"
          >
            Anterior
          </generic-button>
          <span role="status">Página {{ page() }} de {{ totalPages() }}</span>
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="page() >= totalPages() || history.isLoading()"
            (click)="nextPage()"
          >
            Siguiente
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="history.isLoading()"
            (click)="history.reload()"
          >
            Actualizar
          </generic-button>
        </nav>
      }
    </section>
  `,
  styleUrl: './student-orders-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentOrdersPageComponent {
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
  readonly forbidden = computed(() => {
    const status = marketProblemOf(this.history.error())?.status;
    return status === 403 || status === 404;
  });
  readonly errorMessage = computed(() =>
    marketErrorMessage(this.history.error(), 'Volvé a intentarlo en unos segundos.'),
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
