import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { userErrorMessage } from '../../../../core/http/user-error-message';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CourseLookupService } from '../../../admin/data-access/course-lookup.service';
import { GovernanceEventType, IaGovernanceAlert } from '../../data-access/ia-governance.models';
import { IaGovernanceService } from '../../data-access/ia-governance.service';
import { AlertSeverityBadgeComponent } from '../../ui/alert-severity-badge/alert-severity-badge.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Page size of the console. The backend paginates; nothing is loaded eagerly. */
const PAGE_SIZE = 10;

/** Spanish label shown for each governance condition. */
const EVENT_LABELS: Record<GovernanceEventType, string> = {
  CURSO_SIN_CALIBRACION: 'Curso sin calibración aprobada',
  DESVIO_RECALIBRACION: 'Desvío en la recalibración',
};

/**
 * AI-governance alert console (G02 HU2/6, T06).
 *
 * Lists the alerts the backend decided this caller may see: an admin sees the
 * whole platform and may narrow by course, a docente titular only ever sees
 * their own, and the course filter is offered accordingly. Opening the
 * calibration console of an alert marks it as read, which is what CA3 asks.
 */
@Component({
  selector: 'app-governance-alerts-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    DatePipe,
    DecimalPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    GenericTitle,
    AlertSeverityBadgeComponent,
    TPipe,
  ],
  template: `
    <section class="alerts-page" aria-labelledby="alerts-heading">
      <header class="page-header">
        <div class="header-titles">
          <generic-title id="alerts-heading" [level]="1">Gobernanza de IA</generic-title>
          <p class="page-subtitle">
            Alertas de calibración de los cursos sobre los que tenés responsabilidad.
          </p>
        </div>
        @if (isAdmin()) {
          <div class="header-filter">
            <label class="filter-label" for="course-filter">Filtrar por curso</label>
            <input
              id="course-filter"
              class="filter-input"
              type="text"
              autocomplete="off"
              placeholder="Identificador del curso"
              [value]="courseFilter() ?? ''"
              (input)="onCourseFilterChange($event)"
            />
          </div>
        }
      </header>

      @if (operationError()) {
        <div class="state-container error-banner-container" role="alert" aria-live="assertive">
          <generic-callout
            tone="danger"
            [live]="false"
            [title]="'iaGovernance.alerts.errors.markAsReadTitle' | t"
          >
            <p>{{ operationError() }}</p>
          </generic-callout>
        </div>
      }

      @if (alertsResource.isLoading()) {
        <div class="state-container" role="status" aria-live="polite">
          <generic-spinner label="Cargando alertas de gobernanza..." />
        </div>
      } @else if (alertsResource.error()) {
        <div class="state-container" role="alert" aria-live="assertive">
          <generic-callout tone="danger" [live]="false" title="Error al cargar las alertas">
            <p>{{ loadErrorMessage() }}</p>
            <div class="callout-actions">
              <generic-button
                variant="ghost"
                size="sm"
                (click)="onRetry()"
                aria-label="Reintentar la carga de alertas de gobernanza"
              >
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        </div>
      } @else if (isEmpty()) {
        <div class="state-container" role="region" aria-label="Sin alertas de gobernanza">
          <generic-empty-state
            title="No hay alertas de gobernanza"
            [description]="emptyDescription()"
          />
        </div>
      } @else {
        <ul class="alerts-list">
          @for (alert of alerts(); track alert.id) {
            <li class="alert-card" [class.alert-card--unread]="!alert.read">
              <div class="alert-main">
                <div class="alert-heading">
                  <app-alert-severity-badge [severity]="alert.severity" />
                  <span class="alert-event">{{ eventLabel(alert) }}</span>
                  @if (!alert.read) {
                    <span class="alert-unread-dot" aria-label="Alerta sin leer"></span>
                  }
                </div>
                <dl class="alert-facts">
                  <div class="fact">
                    <dt>Curso</dt>
                    <dd>{{ courses.label(alert.courseId) }}</dd>
                  </div>
                  <div class="fact">
                    <dt>Detectada</dt>
                    <dd>{{ alert.eventDate | date: 'dd/MM/yyyy HH:mm' }}</dd>
                  </div>
                  @if (alert.deviationMetric !== null) {
                    <div class="fact">
                      <dt>Desvío</dt>
                      <dd>{{ alert.deviationMetric | number: '1.0-2' }}%</dd>
                    </div>
                  }
                </dl>
              </div>
              <div class="alert-actions">
                <generic-button
                  variant="primary"
                  size="sm"
                  (click)="onOpenConsole(alert)"
                  [attr.aria-label]="
                    'Abrir la consola de calibración del curso ' + courses.label(alert.courseId)
                  "
                >
                  Abrir consola
                </generic-button>
                @if (!alert.read) {
                  <generic-button
                    variant="ghost"
                    size="sm"
                    (click)="onMarkAsRead(alert)"
                    [attr.aria-label]="
                      'Marcar como leída la alerta del curso ' + courses.label(alert.courseId)
                    "
                  >
                    Marcar como leída
                  </generic-button>
                }
              </div>
            </li>
          }
        </ul>
      }

      <!-- Outside the list branch: off the first page the pager stays even when the page came
           back empty, so the user can always go back. -->
      @if (
        !alertsResource.isLoading() && !alertsResource.error() && (total() > pageSize || page() > 0)
      ) {
        <generic-pagination
          appAnnouncePagination
          [page]="page()"
          (pageChange)="onPageChange($event)"
          [pageSize]="pageSize"
          [pageSizeOptions]="[]"
          [total]="total()"
          [noun]="'iaGovernance.alerts.noun' | t"
          [showingLabel]="'common.pagination.showing' | t"
          [ofLabel]="'common.pagination.of' | t"
          [navLabel]="'common.pagination.nav' | t"
          [previousLabel]="'common.pagination.previous' | t"
          [nextLabel]="'common.pagination.next' | t"
          [pageLabel]="'common.pagination.page' | t"
          [pageSizeLabel]="'common.pagination.pageSize' | t"
        />
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .alerts-page {
        display: grid;
        gap: var(--page-gap);
      }

      .page-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .page-subtitle {
        font-size: var(--fs-small);
        margin: var(--space-1) 0 0;
        color: var(--tpi-text-secondary);
      }

      .header-filter {
        display: grid;
        gap: 0.25rem;
      }

      .filter-label {
        font-size: var(--fs-micro);
        font-weight: 600;
        color: var(--tpi-text-secondary);
      }

      .filter-input {
        padding: 0.5rem 0.75rem;
        min-width: 18rem;
        font: inherit;
        color: var(--tpi-text);
        background: var(--tpi-surface);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
      }

      .filter-input:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 1px;
      }

      .state-container {
        padding: 3rem 1rem;
        display: flex;
        justify-content: center;
        align-items: center;
      }

      .error-banner-container {
        padding: 0;
      }

      .callout-actions {
        margin-top: 0.75rem;
      }

      .alerts-list {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .alert-card {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 1rem;
        flex-wrap: wrap;
        padding: 1rem;
        background: var(--tpi-surface);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card);
      }

      .alert-card--unread {
        border-color: var(--tpi-primary);
      }

      .alert-main {
        display: grid;
        gap: 0.5rem;
        min-width: 0;
      }

      .alert-heading {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
      }

      .alert-event {
        font-weight: 600;
        color: var(--tpi-text);
      }

      .alert-unread-dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        background: var(--tpi-primary);
      }

      .alert-facts {
        display: flex;
        gap: 1.5rem;
        flex-wrap: wrap;
        margin: 0;
        font-size: var(--fs-small);
      }

      .fact dt {
        font-weight: 600;
        color: var(--tpi-text-secondary);
      }

      .fact dd {
        margin: 0.125rem 0 0;
        color: var(--tpi-text);
      }

      .alert-actions {
        display: flex;
        gap: 0.5rem;
        align-items: center;
      }
    `,
  ],
  providers: [CourseLookupService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GovernanceAlertsPageComponent {
  /** Names the courses of the alerts: the page shows a course by its name, never by its id. */
  protected readonly courses = inject(CourseLookupService);
  private readonly governanceService = inject(IaGovernanceService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  /** Only an admin may widen the scope; the backend ignores the filter otherwise. */
  readonly isAdmin = this.tokenStore.isAdmin;

  /** Zero-based page index requested to the backend. */
  readonly page = signal(0);

  /** Alerts per page, for the pager. */
  protected readonly pageSize = PAGE_SIZE;

  /** Course filter, admins only; null means "every course I may see". */
  readonly courseFilter = signal<string | null>(null);

  /** Error of the last mark-as-read command, shown as a banner. */
  readonly operationError = signal<string | null>(null);

  /** Alerts visible to the caller, re-fetched whenever page or filter change. */
  readonly alertsResource = this.governanceService.alertsResource(() => ({
    page: this.page(),
    size: PAGE_SIZE,
    courseId: this.courseFilter(),
  }));

  /** Alerts in the current page. */
  readonly alerts = computed<IaGovernanceAlert[]>(() => this.alertsResource.value()?.items ?? []);

  /** Total number of alerts visible to the caller. */
  readonly total = computed(() => this.alertsResource.value()?.total ?? 0);

  /** Total number of pages; at least one, so the status never reads "de 0". */
  readonly totalPages = computed(() => Math.max(this.alertsResource.value()?.totalPages ?? 0, 1));

  /** Zero-based index of the last page the backend reports. */
  readonly lastPage = computed(() => this.totalPages() - 1);

  /** Whether another page follows the current one. */
  readonly hasNext = computed(() => this.alertsResource.value()?.hasNext ?? false);

  private readonly errorStatus = computed(() => {
    const error: unknown = this.alertsResource.error();
    return httpStatusOf(error);
  });

  readonly loadErrorMessage = computed(() => {
    const status = this.errorStatus();
    if (status === 403) {
      return 'No tenés permisos para consultar las alertas de gobernanza de la plataforma.';
    }
    if (status === 0) {
      return 'No pudimos conectar con el servidor. Comprobá tu conexión a internet e intentá de nuevo.';
    }
    if (status !== null && status >= 500) {
      return 'El servidor no pudo procesar la solicitud de alertas. Por favor, reintentá en unos momentos.';
    }
    return 'No fue posible obtener las alertas de gobernanza desde el servidor. Reintentá en unos instantes.';
  });

  /** Whether the console loaded successfully and has nothing to show. */
  readonly isEmpty = computed(
    () =>
      !this.alertsResource.isLoading() &&
      !this.alertsResource.error() &&
      this.alerts().length === 0,
  );

  /** Tells an empty inbox apart from a filter that matched nothing. */
  readonly emptyDescription = computed(() =>
    this.courseFilter()
      ? 'Ningún curso coincide con el filtro aplicado.'
      : 'No hay cursos con problemas de calibración pendientes.',
  );

  constructor() {
    // Ask for the name of each course the page lists.
    effect(() => this.courses.request(this.alerts().map(alert => alert.courseId)));
    // When alerts are resolved elsewhere the total can shrink below the page on screen, which
    // would leave an empty page; go back to the last page that still has alerts.
    effect(() => {
      if (this.alertsResource.isLoading() || this.alertsResource.value() === undefined) return;
      const lastPage = this.lastPage();
      if (this.page() > lastPage) this.page.set(lastPage);
    });
  }

  /**
   * Spanish label of the governance condition that produced an alert.
   *
   * @param alert alert to label.
   * @returns the label.
   */
  eventLabel(alert: IaGovernanceAlert): string {
    return EVENT_LABELS[alert.eventType];
  }

  /**
   * Applies the course filter and returns to the first page, so a narrowed
   * list never opens on a page index that belonged to the wider one.
   *
   * @param event input event carrying the new filter.
   */
  onCourseFilterChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    this.courseFilter.set(value.length > 0 ? value : null);
    this.page.set(0);
  }

  /**
   * Opens the calibration console of an alert and marks it as read (CA3).
   * The navigation is not held back by the command: the recipient asked to
   * see the course, and a failed mark is recoverable from the list.
   *
   * @param alert alert whose console is being opened.
   */
  onOpenConsole(alert: IaGovernanceAlert): void {
    if (!alert.read) {
      this.markAsRead(alert);
    }
    void this.router.navigateByUrl(alert.targetUrl);
  }

  /**
   * Marks one alert as read without leaving the list.
   *
   * @param alert alert to mark.
   */
  onMarkAsRead(alert: IaGovernanceAlert): void {
    this.markAsRead(alert);
  }

  /** Page picked in the pager (zero-based). */
  onPageChange(page: number): void {
    this.page.set(Math.max(page, 0));
  }

  /** Moves to the previous page. */
  onPreviousPage(): void {
    this.page.update(current => Math.max(current - 1, 0));
  }

  /** Moves to the next page. */
  onNextPage(): void {
    if (this.hasNext()) {
      this.page.update(current => current + 1);
    }
  }

  /** Retries the query after a network or API failure. */
  onRetry(): void {
    this.operationError.set(null);
    this.alertsResource.reload();
  }

  /**
   * Sends the mark-as-read command and refreshes the list from the backend,
   * which owns the read state.
   *
   * @param alert alert to mark.
   */
  private markAsRead(alert: IaGovernanceAlert): void {
    this.governanceService.markAlertAsRead(alert.id).subscribe({
      next: () => {
        this.operationError.set(null);
        this.alertsResource.reload();
      },
      error: (error: unknown) => {
        // The service skips the global toast: this toast is the only one, and it stays visible
        // after onOpenConsole navigates away from the banner.
        const message = userErrorMessage(
          error,
          this.i18n,
          this.i18n.t('iaGovernance.alerts.errors.markAsRead'),
        );
        this.operationError.set(message);
        this.toast.error(message);
      },
    });
  }
}
