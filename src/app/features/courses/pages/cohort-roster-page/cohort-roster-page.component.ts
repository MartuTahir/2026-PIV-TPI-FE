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
  GenericInput,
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
    GenericInput,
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
        <generic-button variant="ghost" size="sm" (click)="goBack()">
          Volver al detalle
        </generic-button>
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
              <generic-button variant="cyan" size="sm" (click)="goToImport()">
                Importar padrón CSV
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
                  variant="ghost"
                  size="sm"
                  aria-label="Importar padrón desde CSV"
                  (click)="goToImport()"
                >
                  Importar padrón
                </generic-button>
              }
              <generic-button
                type="button"
                variant="cyan"
                size="sm"
                aria-label="Exportar el padrón completo a CSV"
                [disabled]="isExporting()"
                (click)="exportRoster()"
              >
                {{ isExporting() ? 'Exportando...' : 'Exportar CSV' }}
              </generic-button>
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

    @media (max-width: 40rem) {
      .page-header {
        align-items: stretch;
        flex-direction: column;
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

  constructor() {
    effect(() => this.facade.setCohortId(this.cohortId() ?? this.courseId() ?? ''));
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

  goBack(): void {
    void this.router.navigate(['/courses', this.facade.cohortId()]);
  }
}
