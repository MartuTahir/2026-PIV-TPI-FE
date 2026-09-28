import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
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
import { RosterFacade } from '../../data-access/roster.facade';
import { RosterTableComponent } from '../../ui/roster-table/roster-table.component';

/**
 * Container page to consult the official roster of a cohort.
 * Orchestrates the real-time search, pagination and async UI states
 * (loading / error / empty) through the RosterFacade, delegating the table
 * rendering to the presentational RosterTableComponent.
 */
@Component({
  selector: 'app-cohort-roster-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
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
          <h1>Padrón de la cohorte</h1>
          <p class="page-subtitle">
            Consultá los alumnos registrados en el padrón oficial de la cohorte.
          </p>
        </div>
        <div class="header-actions">
          @if (canWrite()) {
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

      <div class="search-bar">
        <generic-input
          label="Buscar alumno"
          placeholder="Buscar por legajo o email institucional"
          [value]="searchTerm()"
          (valueChange)="onSearchChange($event)"
        />
        <p class="search-hint">
          La búsqueda se aplica en tiempo real sobre el legajo y el email institucional.
        </p>
      </div>

      <main class="roster-section" aria-live="polite">
        @if (isLoading()) {
          <div class="state-container" aria-label="Cargando padrón" aria-busy="true">
            <generic-spinner label="Cargando el padrón de la cohorte..." />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" title="Error al cargar el padrón">
            <p>
              {{ errorMessage() }}
            </p>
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
                Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }}
                alumnos)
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
      border-bottom: 1px solid var(--border-subtle, #c4b396);
    }

    .page-titles h1 {
      margin: 0 0 0.35rem;
      font-size: 1.5rem;
      color: var(--text-primary, #1e1913);
    }

    .page-subtitle {
      margin: 0;
      font-size: 0.9375rem;
      color: var(--text-muted, #3a342c);
    }

    .search-bar {
      display: grid;
      gap: 0.375rem;
    }

    .search-hint {
      font-size: 0.8125rem;
      color: var(--text-muted, #3a342c);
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
      color: var(--text-muted, #3a342c);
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
      border-top: 1px solid var(--border-subtle, #c4b396);
      font-size: 0.875rem;
      color: var(--text-muted, #3a342c);
    }

    .pagination-buttons {
      display: flex;
      gap: 0.5rem;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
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
      .page-header {
        align-items: stretch;
        flex-direction: column;
      }

      .roster-modal-option {
        flex-direction: column;
        align-items: flex-start;
      }

      .pagination-bar {
        flex-direction: column;
        gap: 0.75rem;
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
  private readonly cohortFacade = inject(CohortContextFacade);

  /**
   * Cohort identifier taken from the route parameter. The cohort layout nests
   * this page under `:cohortId`, so that is the name `withComponentInputBinding`
   * resolves; `courseId` is retained as an alias for the former top-level
   * `:courseId/roster` route shape.
   */
  readonly cohortId = input<string>();
  readonly courseId = input<string>();

  /** Whether the user has write permissions in the active cohort. */
  readonly canWrite = this.cohortFacade.canWrite;

  /** True while the CSV export request is in flight. */
  readonly isExporting = signal(false);

  /** Error message shown when the CSV export fails. */
  readonly exportError = signal('');

  /** Whether the roster action modal (import or export) is open. */
  readonly isRosterModalOpen = signal(false);

  constructor() {
    effect(() =>
      this.facade.setCohortId(
        this.cohortId() ?? this.courseId() ?? this.cohortFacade.cohort()?.id ?? '',
      ),
    );
  }

  readonly students = this.facade.students;
  readonly searchTerm = this.facade.searchTerm;
  readonly page = this.facade.page;
  readonly totalPages = this.facade.totalPages;
  readonly totalElements = this.facade.totalElements;
  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;
  readonly isEmpty = this.facade.isEmpty;
  readonly hasActiveSearch = this.facade.hasActiveSearch;

  readonly errorMessage = computed<string>(() => {
    const err = this.error();
    if (err instanceof ApiError) {
      return err.problem.detail || err.problem.title || 'Error al cargar el padrón.';
    }
    return 'No se pudieron obtener los alumnos del padrón. Verificá que el backend esté activo.';
  });

  readonly emptyStateDescription = computed(() =>
    this.facade.hasActiveSearch()
      ? 'Probá ajustar la búsqueda o verificá que haya alumnos cargados para ese criterio.'
      : 'Todavía no se registraron alumnos en el padrón de esta cohorte.',
  );

  onSearchChange(term: string): void {
    this.facade.setSearch(term);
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

  /** Navigates to the CSV import page for this cohort. */
  goToImport(): void {
    const cohortId = this.facade.cohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'import']);
    }
  }

  /** Downloads the full official roster as a CSV file. */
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

  /** Opens the roster action modal (import or export). */
  openRosterActionModal(): void {
    if (this.canWrite()) {
      this.isRosterModalOpen.set(true);
    }
  }

  /** Closes the roster action modal. */
  closeRosterActionModal(): void {
    this.isRosterModalOpen.set(false);
  }

  /** Selects the import action from the modal, closing it and navigating to the import page. */
  selectImportOption(): void {
    this.closeRosterActionModal();
    this.goToImport();
  }

  /** Selects the export action from the modal, closing it and initiating the CSV export. */
  selectExportOption(): void {
    this.closeRosterActionModal();
    this.exportRoster();
  }

  goBack(): void {
    void this.router.navigate(['/courses', this.facade.cohortId()]);
  }
}
