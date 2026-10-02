import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericModal,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import { EnrollmentResponse, EnrollmentStatus } from '../../data-access/enrollment.models';
import { RosterFacade } from '../../data-access/roster.facade';
import {
  EnrollmentDecisionMode,
  EnrollmentDecisionModalComponent,
} from '../../ui/enrollment-decision-modal/enrollment-decision-modal.component';
import { RosterTableComponent } from '../../ui/roster-table/roster-table.component';

export type RosterViewTab = 'roster' | 'pending';
export type DateFilterMode = 'specific' | 'range';

function backendEnrollmentErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.problem.detail ?? fallback;
  }
  return fallback;
}

/**
 * Container page to consult the official roster of a cohort and manage
 * pending enrollment requests in a single unified view.
 *
 * Per requirements:
 * - Search filters for roster are strictly restricted to Email and Date (specific or range).
 * - Minimizes navigation steps by unifying Roster and Pending Requests.
 */
@Component({
  selector: 'app-cohort-roster-page',
  standalone: true,
  imports: [
    DatePipe,
    EnrollmentDecisionModalComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericModal,
    GenericSpinner,
    RosterTableComponent,
  ],
  template: `
    <section class="roster-page">
      <header class="page-header">
        <div class="page-titles">
          <h1>
            {{ activeTab() === 'roster' ? 'Padrón de la cohorte' : 'Solicitudes Pendientes' }}
          </h1>
          <p class="page-subtitle">
            {{
              activeTab() === 'roster'
                ? 'Consultá los alumnos registrados en el padrón oficial de la cohorte.'
                : 'Gestioná las solicitudes de inscripción de alumnos fuera de padrón.'
            }}
          </p>
        </div>
        <div class="header-actions">
          @if (canWrite() && activeTab() === 'roster') {
            <generic-button
              variant="cyan"
              size="sm"
              aria-label="Cargar padrón"
              (click)="openRosterActionModal()"
            >
              Cargar padrón
            </generic-button>
          }
          <generic-button variant="ghost" size="sm" (click)="goBack()">
            Volver al detalle
          </generic-button>
        </div>
      </header>

      <!-- Segmented View Selector -->
      <div class="view-tabs" role="tablist" aria-label="Vistas de alumnos y matrículas">
        <generic-button
          [variant]="activeTab() === 'roster' ? 'cyan' : 'ghost'"
          size="sm"
          role="tab"
          [attr.aria-selected]="activeTab() === 'roster'"
          (click)="selectTab('roster')"
        >
          <generic-icon name="user" [size]="14" label="Padrón" />
          Padrón de Alumnos ({{ totalElements() }})
        </generic-button>
        <generic-button
          [variant]="activeTab() === 'pending' ? 'magenta' : 'ghost'"
          size="sm"
          role="tab"
          [attr.aria-selected]="activeTab() === 'pending'"
          (click)="selectTab('pending')"
        >
          <generic-icon name="clock" [size]="14" label="Solicitudes" />
          Solicitudes Pendientes
          @if (pendingRequestsCount() > 0) {
            <generic-badge tone="magenta" appearance="solid" size="sm">
              {{ pendingRequestsCount() }}
            </generic-badge>
          }
        </generic-button>
      </div>

      <!-- ================= ROSTER TAB ================= -->
      @if (activeTab() === 'roster') {
        <div class="filters-panel" role="search" aria-label="Filtros del padrón">
          <div class="filter-row">
            <div class="filter-field email-field">
              <generic-input
                label="Buscar por email"
                placeholder="ejemplo@utn.edu.ar"
                [value]="searchTerm()"
                (valueChange)="onEmailSearchChange($event)"
              />
            </div>

            <div class="date-mode-selector">
              <span class="filter-sublabel">Filtrar por fecha:</span>
              <div class="date-mode-buttons">
                <generic-button
                  [variant]="dateFilterMode() === 'specific' ? 'cyan' : 'ghost'"
                  size="sm"
                  (click)="setDateMode('specific')"
                >
                  Fecha específica
                </generic-button>
                <generic-button
                  [variant]="dateFilterMode() === 'range' ? 'cyan' : 'ghost'"
                  size="sm"
                  (click)="setDateMode('range')"
                >
                  Rango de fechas
                </generic-button>
              </div>
            </div>
          </div>

          <div class="date-inputs-row">
            @if (dateFilterMode() === 'specific') {
              <div class="filter-field date-field">
                <generic-input
                  label="Fecha (AAAA-MM-DD)"
                  placeholder="2026-03-01"
                  [value]="specificDate()"
                  (valueChange)="onSpecificDateChange($event)"
                />
              </div>
            } @else {
              <div class="filter-field date-field">
                <generic-input
                  label="Desde (AAAA-MM-DD)"
                  placeholder="2026-03-01"
                  [value]="startDate()"
                  (valueChange)="onStartDateChange($event)"
                />
              </div>
              <div class="filter-field date-field">
                <generic-input
                  label="Hasta (AAAA-MM-DD)"
                  placeholder="2026-12-31"
                  [value]="endDate()"
                  (valueChange)="onEndDateChange($event)"
                />
              </div>
            }

            @if (hasActiveDateFilter()) {
              <div class="clear-date-action">
                <generic-button variant="ghost" size="sm" (click)="clearDates()">
                  Limpiar fechas
                </generic-button>
              </div>
            }
          </div>

          <p class="search-hint">
            Filtros permitidos: únicamente por correo electrónico y por fecha (específica o rango).
          </p>
        </div>

        <main class="roster-section" aria-live="polite">
          @if (isLoading()) {
            <div class="state-container" aria-label="Cargando padrón" aria-busy="true">
              <generic-spinner label="Cargando el padrón de la cohorte..." />
            </div>
          } @else if (error()) {
            <generic-callout tone="red" title="Error al cargar el padrón">
              <p>{{ errorMessage() }}</p>
              <div class="retry-action">
                <generic-button variant="ghost" size="sm" (click)="reloadRoster()">
                  Reintentar
                </generic-button>
              </div>
            </generic-callout>
          } @else if (isEmpty()) {
            <generic-empty-state
              [title]="hasActiveSearch() ? 'Sin resultados para la búsqueda' : 'Padrón sin alumnos'"
              [description]="emptyStateDescription()"
            />
            @if (!hasActiveSearch() && canWrite()) {
              <div class="empty-action">
                <generic-button variant="cyan" size="sm" (click)="openRosterActionModal()">
                  Cargar padrón
                </generic-button>
              </div>
            }
          } @else {
            <div class="roster-toolbar">
              <p class="table-summary">{{ totalElements() }} alumnos en el padrón</p>
              <div class="toolbar-actions">
                @if (canWrite()) {
                  <generic-button
                    type="button"
                    variant="cyan"
                    size="sm"
                    aria-label="Cargar padrón (importar o exportar)"
                    (click)="openRosterActionModal()"
                  >
                    Cargar padrón
                  </generic-button>
                }
              </div>
            </div>

            @if (exportError()) {
              <generic-callout tone="red" title="No se pudo exportar el padrón">
                <p>{{ exportError() }}</p>
              </generic-callout>
            }

            <app-roster-table [students]="students()" />

            @if (totalPages() > 1) {
              <nav class="pagination-bar" aria-label="Paginación del padrón">
                <span class="pagination-info">
                  Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }} alumnos)
                </span>
                <div class="pagination-buttons">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() === 0"
                    aria-label="Página anterior"
                    (click)="prevPage()"
                  >
                    Anterior
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() >= totalPages() - 1"
                    aria-label="Página siguiente"
                    (click)="nextPage()"
                  >
                    Siguiente
                  </generic-button>
                </div>
              </nav>
            }
          }
        </main>
      }

      <!-- ================= PENDING REQUESTS TAB ================= -->
      @if (activeTab() === 'pending') {
        <div class="status-filter" role="group" aria-label="Filtrar solicitudes por estado">
          @for (option of statusOptions; track option.value) {
            <generic-button
              [variant]="enrollmentStatusFilter() === option.value ? 'magenta' : 'ghost'"
              size="sm"
              (click)="changeEnrollmentStatus(option.value)"
            >
              {{ option.label }}
            </generic-button>
          }
        </div>

        @if (decisionSuccessMessage()) {
          <generic-callout tone="green" title="Decisión registrada">
            <p>{{ decisionSuccessMessage() }}</p>
          </generic-callout>
        }

        @if (isEnrollmentsLoading()) {
          <div class="state-container" aria-busy="true" aria-label="Cargando solicitudes">
            <generic-spinner label="Cargando solicitudes..." />
          </div>
        } @else if (enrollmentsLoadError()) {
          <generic-callout tone="red" title="No se pudieron cargar las solicitudes">
            <p>Revisá que el backend esté activo e intentá de nuevo.</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reloadEnrollments()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        } @else if (enrollmentRequests().length === 0) {
          <generic-empty-state
            [title]="pendingEmptyTitle()"
            [description]="pendingEmptyDescription()"
          />
        } @else {
          <div class="requests-list">
            @for (request of enrollmentRequests(); track request.id) {
              <generic-card tone="gold" padding="md">
                <div class="request-row">
                  <div class="request-info">
                    <div class="request-title-row">
                      <span class="student-id">
                        {{
                          request.studentNumber
                            ? 'Legajo ' + request.studentNumber
                            : 'Sin legajo declarado'
                        }}
                      </span>
                      <generic-badge
                        [tone]="enrollmentBadgeTone(request.status)"
                        appearance="outline"
                        size="sm"
                      >
                        {{ enrollmentStatusLabel(request.status) }}
                      </generic-badge>
                    </div>
                    <span class="request-meta">
                      Solicitado el {{ request.createdAt | date: 'short' }} · ID de alumno:
                      {{ request.studentId }}
                    </span>
                  </div>

                  @if (canWrite() && request.status === 'PENDING') {
                    <div class="request-actions">
                      <generic-button
                        variant="magenta"
                        size="sm"
                        (click)="openDecision(request, 'reject')"
                      >
                        Rechazar
                      </generic-button>
                      <generic-button
                        variant="green"
                        size="sm"
                        (click)="openDecision(request, 'approve')"
                      >
                        Aprobar
                      </generic-button>
                    </div>
                  }
                </div>
              </generic-card>
            }
          </div>
        }
      }

      <!-- Roster Import / Export Action Modal -->
      @if (isRosterModalOpen()) {
        <generic-modal
          [open]="true"
          title="Gestión de Padrón"
          subtitle="Seleccioná si deseás cargar alumnos mediante un archivo CSV o descargar el padrón actual de la cohorte."
          tone="cyan"
          size="md"
          (closed)="closeRosterActionModal()"
        >
          <div class="roster-modal-content">
            <div class="roster-modal-option">
              <div class="option-info">
                <h3>
                  <generic-icon name="upload" [size]="18" label="Importar" />
                  Importar padrón CSV
                </h3>
                <p>
                  Descargá la plantilla, completala y subí el archivo con los alumnos a matricular.
                </p>
              </div>
              <generic-button variant="cyan" size="sm" (click)="selectImportOption()">
                Importar alumnos
              </generic-button>
            </div>

            <div class="roster-modal-divider"></div>

            <div class="roster-modal-option">
              <div class="option-info">
                <h3>
                  <generic-icon name="folder" [size]="18" label="Exportar" />
                  Exportar padrón a CSV
                </h3>
                <p>
                  Descargá la lista completa de alumnos actualmente matriculados en esta cohorte.
                </p>
              </div>
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="isExporting()"
                (click)="selectExportOption()"
              >
                {{ isExporting() ? 'Exportando...' : 'Descargar CSV' }}
              </generic-button>
            </div>
          </div>

          <div footer class="roster-modal-footer">
            <generic-button variant="ghost" size="sm" (click)="closeRosterActionModal()">
              Cerrar
            </generic-button>
          </div>
        </generic-modal>
      }

      <!-- Enrollment Exception Decision Modal -->
      @if (activeDecisionRequest(); as request) {
        <app-enrollment-decision-modal
          [mode]="decisionMode()!"
          [submitting]="isSubmittingDecision()"
          [requestError]="decisionRequestError()"
          (confirmed)="confirmDecision(request, $event)"
          (cancelled)="closeDecision()"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
      background-color: var(--bg-app);
      min-height: 100vh;
    }

    .roster-page {
      display: grid;
      gap: 1.5rem;
      max-width: 68rem;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, #333);
    }

    .page-titles h1 {
      margin: 0 0 0.35rem;
      font-size: 1.5rem;
      color: var(--text-primary, #fff);
    }

    .page-subtitle {
      margin: 0;
      font-size: 0.9375rem;
      color: var(--text-muted, #9ca3af);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .view-tabs {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--border-subtle, #333);
      flex-wrap: wrap;
    }

    .filters-panel {
      display: grid;
      gap: 0.75rem;
      background: var(--bg-surface, #1e2024);
      padding: 1.25rem;
      border-radius: 8px;
      border: 1px solid var(--border-subtle, #333);
    }

    .filter-row {
      display: flex;
      align-items: flex-end;
      gap: 1.25rem;
      flex-wrap: wrap;
    }

    .filter-field {
      flex: 1;
      min-width: 14rem;
    }

    .email-field {
      flex: 2;
    }

    .date-mode-selector {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .filter-sublabel {
      font-size: 0.8125rem;
      color: var(--text-muted, #9ca3af);
    }

    .date-mode-buttons {
      display: flex;
      gap: 0.5rem;
    }

    .date-inputs-row {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .clear-date-action {
      margin-bottom: 0.25rem;
    }

    .search-hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--text-muted, #9ca3af);
    }

    .roster-section {
      min-height: 16rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 4rem 1rem;
    }

    .roster-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.75rem;
    }

    .toolbar-actions {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }

    .empty-action {
      display: flex;
      justify-content: center;
      margin-top: 1rem;
    }

    .table-summary {
      margin: 0;
      font-size: 0.875rem;
      color: var(--text-muted, #9ca3af);
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 1.5rem;
      margin-top: 1.5rem;
      border-top: 1px solid var(--border-subtle, #333);
      font-size: 0.875rem;
      color: var(--text-muted, #9ca3af);
    }

    .pagination-buttons {
      display: flex;
      gap: 0.5rem;
    }

    .status-filter {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .requests-list {
      display: grid;
      gap: 0.75rem;
    }

    .request-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .request-info {
      display: grid;
      gap: 0.25rem;
    }

    .request-title-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .student-id {
      font-weight: 600;
      color: var(--text-primary, #fff);
    }

    .request-meta {
      font-size: 0.8rem;
      color: var(--text-muted, #9ca3af);
    }

    .request-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .roster-modal-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      padding: 0.5rem 0;
    }

    .roster-modal-option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.25rem;
      padding: 1rem;
      border: 1px solid var(--border-subtle, #333);
      border-radius: 6px;
      background: var(--bg-surface-alt, #1e2024);
    }

    .option-info {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .option-info h3 {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-size: 1rem;
      color: var(--text-primary, #fff);
      font-weight: 600;
    }

    .option-info p {
      margin: 0;
      font-size: 0.85rem;
      color: var(--text-muted, #9ca3af);
    }

    .roster-modal-divider {
      height: 1px;
      background: var(--border-subtle, #333);
      margin: -0.25rem 0;
    }

    .roster-modal-footer {
      display: flex;
      justify-content: flex-end;
      width: 100%;
    }

    @media (max-width: 40rem) {
      .page-header,
      .roster-modal-option,
      .pagination-bar {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortRosterPageComponent {
  private readonly facade = inject(RosterFacade);
  private readonly coursesService = inject(CoursesService);
  private readonly persistBlob = inject(BLOB_SAVER);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly cohortFacade = inject(CohortContextFacade);

  /**
   * Cohort identifier taken from the route parameter.
   */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  /** Tab switcher: 'roster' (Padrón) or 'pending' (Solicitudes Pendientes). */
  readonly activeTab = signal<RosterViewTab>('roster');

  /** Filter mode for dates in roster: 'specific' or 'range'. */
  readonly dateFilterMode = signal<DateFilterMode>('specific');

  /** Whether the user has write permissions in the active cohort. */
  readonly canWrite = this.cohortFacade.canWrite;

  /** CSV export states. */
  readonly isExporting = signal(false);
  readonly exportError = signal('');
  readonly isRosterModalOpen = signal(false);

  // ------------------ ROSTER SIGNALS ------------------
  readonly students = this.facade.students;
  readonly searchTerm = this.facade.searchTerm;
  readonly specificDate = this.facade.specificDate;
  readonly startDate = this.facade.startDate;
  readonly endDate = this.facade.endDate;
  readonly page = this.facade.page;
  readonly totalPages = this.facade.totalPages;
  readonly totalElements = this.facade.totalElements;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly isEmpty = this.facade.isEmpty;
  readonly hasActiveSearch = this.facade.hasActiveSearch;

  readonly hasActiveDateFilter = computed(() => {
    return (
      this.specificDate().trim().length > 0 ||
      this.startDate().trim().length > 0 ||
      this.endDate().trim().length > 0
    );
  });

  readonly errorMessage = computed<string>(() => {
    const err = this.error();
    if (err instanceof ApiError) {
      return err.problem.detail || err.problem.title || 'Error al cargar el padrón.';
    }
    return 'No se pudieron obtener los alumnos del padrón. Verificá que el backend esté activo.';
  });

  readonly emptyStateDescription = computed(() =>
    this.facade.hasActiveSearch()
      ? 'Probá ajustar los filtros de email o fecha.'
      : 'Todavía no se registraron alumnos en el padrón de esta cohorte.',
  );

  // ------------------ PENDING ENROLLMENTS ------------------
  readonly statusOptions: readonly { value: EnrollmentStatus; label: string }[] = [
    { value: 'PENDING', label: 'Pendientes' },
    { value: 'VALIDATED', label: 'Validadas' },
    { value: 'REJECTED', label: 'Rechazadas' },
  ];

  readonly enrollmentStatusFilter = signal<EnrollmentStatus>('PENDING');

  private readonly enrollmentsResource = this.coursesService.getCohortEnrollmentsResource(
    () => this.cohortId() ?? this.courseId() ?? this.cohortFacade.cohort()?.id,
    this.enrollmentStatusFilter,
  );

  readonly enrollmentRequests = computed<EnrollmentResponse[]>(
    () => this.enrollmentsResource.value()?.content ?? [],
  );
  readonly isEnrollmentsLoading = this.enrollmentsResource.isLoading;
  readonly enrollmentsLoadError = this.enrollmentsResource.error;

  readonly pendingRequestsCount = computed<number>(() => {
    if (this.enrollmentStatusFilter() === 'PENDING') {
      return this.enrollmentRequests().length;
    }
    return 0;
  });

  readonly pendingEmptyTitle = computed(
    () =>
      `No hay matrículas ${this.enrollmentStatusLabel(this.enrollmentStatusFilter()).toLowerCase()}`,
  );

  readonly pendingEmptyDescription = computed(() =>
    this.enrollmentStatusFilter() === 'PENDING'
      ? 'Todas las matrículas de esta cohorte fueron resueltas o llegaron validadas por padrón.'
      : 'Probá con otro estado para ver el resto de las matrículas de la cohorte.',
  );

  readonly activeDecisionRequest = signal<EnrollmentResponse | null>(null);
  readonly decisionMode = signal<EnrollmentDecisionMode | null>(null);
  readonly isSubmittingDecision = signal(false);
  readonly decisionRequestError = signal('');
  readonly decisionSuccessMessage = signal('');

  constructor() {
    effect(() => {
      const id = this.cohortId() ?? this.courseId() ?? this.cohortFacade.cohort()?.id ?? '';
      this.facade.setCohortId(id);
    });

    // Check query params if route arrives with tab=pending
    const initialTab = this.route.snapshot.queryParamMap.get('tab');
    if (initialTab === 'pending') {
      this.activeTab.set('pending');
    }
  }

  selectTab(tab: RosterViewTab): void {
    this.activeTab.set(tab);
  }

  // ------------------ ROSTER SEARCH & FILTERS ------------------
  onEmailSearchChange(term: string): void {
    this.facade.setSearch(term);
  }

  setDateMode(mode: DateFilterMode): void {
    this.dateFilterMode.set(mode);
    this.facade.clearDateFilters();
  }

  onSpecificDateChange(date: string): void {
    this.facade.setSpecificDate(date);
  }

  onStartDateChange(start: string): void {
    this.facade.setDateRange(start, this.endDate());
  }

  onEndDateChange(end: string): void {
    this.facade.setDateRange(this.startDate(), end);
  }

  clearDates(): void {
    this.facade.clearDateFilters();
  }

  nextPage(): void {
    this.facade.nextPage();
  }

  prevPage(): void {
    this.facade.prevPage();
  }

  reloadRoster(): void {
    this.facade.reload();
  }

  // ------------------ ENROLLMENTS ACTIONS ------------------
  changeEnrollmentStatus(status: EnrollmentStatus): void {
    this.enrollmentStatusFilter.set(status);
    this.closeDecision();
    this.decisionSuccessMessage.set('');
  }

  enrollmentStatusLabel(status: EnrollmentStatus): string {
    switch (status) {
      case 'VALIDATED':
        return 'Validada';
      case 'REJECTED':
        return 'Rechazada';
      default:
        return 'Pendiente';
    }
  }

  enrollmentBadgeTone(status: EnrollmentStatus): 'gold' | 'green' | 'magenta' {
    switch (status) {
      case 'VALIDATED':
        return 'green';
      case 'REJECTED':
        return 'magenta';
      default:
        return 'gold';
    }
  }

  reloadEnrollments(): void {
    this.enrollmentsResource.reload();
  }

  openDecision(request: EnrollmentResponse, mode: EnrollmentDecisionMode): void {
    if (!this.canWrite()) return;
    this.decisionSuccessMessage.set('');
    this.decisionRequestError.set('');
    this.activeDecisionRequest.set(request);
    this.decisionMode.set(mode);
  }

  closeDecision(): void {
    if (this.isSubmittingDecision()) return;
    this.activeDecisionRequest.set(null);
    this.decisionMode.set(null);
  }

  confirmDecision(request: EnrollmentResponse, reason: string): void {
    const mode = this.decisionMode();
    if (!mode) return;

    this.isSubmittingDecision.set(true);
    this.decisionRequestError.set('');
    const decision$ =
      mode === 'approve'
        ? this.coursesService.approveEnrollmentException(request.id, reason)
        : this.coursesService.rejectEnrollment(request.id, reason);

    decision$.pipe(finalize(() => this.isSubmittingDecision.set(false))).subscribe({
      next: () => {
        this.decisionSuccessMessage.set(
          mode === 'approve'
            ? 'La matrícula fue aprobada por excepción.'
            : 'La matrícula fue rechazada.',
        );
        this.activeDecisionRequest.set(null);
        this.decisionMode.set(null);
        this.reloadEnrollments();
      },
      error: (error: unknown) => {
        this.decisionRequestError.set(
          backendEnrollmentErrorMessage(
            error,
            'No se pudo registrar la decisión. Intenta de nuevo.',
          ),
        );
      },
    });
  }

  // ------------------ IMPORT / EXPORT & NAVIGATION ------------------
  goToImport(): void {
    const cohortId = this.facade.cohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'import']);
    }
  }

  exportRoster(): void {
    const cohortId = this.facade.cohortId();
    if (!cohortId || this.isExporting()) {
      return;
    }
    this.isExporting.set(true);
    this.exportError.set('');

    this.coursesService
      .exportCohortRosterCsv(cohortId)
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: blob => {
          this.persistBlob(blob, `padron-${cohortId}.csv`);
        },
        error: (err: unknown) => {
          if (err instanceof ApiError) {
            this.exportError.set(
              err.problem.detail ||
                err.problem.title ||
                'No se pudo generar el CSV del padrón. Intentalo nuevamente.',
            );
          } else {
            this.exportError.set('No se pudo generar el CSV del padrón. Intentalo nuevamente.');
          }
        },
      });
  }

  openRosterActionModal(): void {
    if (this.canWrite()) {
      this.isRosterModalOpen.set(true);
    }
  }

  closeRosterActionModal(): void {
    this.isRosterModalOpen.set(false);
  }

  selectImportOption(): void {
    this.closeRosterActionModal();
    this.goToImport();
  }

  selectExportOption(): void {
    this.closeRosterActionModal();
    this.exportRoster();
  }

  goBack(): void {
    void this.router.navigate(['/courses', this.facade.cohortId()]);
  }
}
