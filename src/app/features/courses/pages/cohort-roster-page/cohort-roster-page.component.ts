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
  GenericPagination,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CoursesService } from '../../data-access/courses.service';
import { RosterFacade } from '../../data-access/roster.facade';
import { RosterUploadOutcome } from '../../data-access/roster-upload.models';
import { RosterTableComponent } from '../../ui/roster-table/roster-table.component';
import { RosterUploadModalComponent } from '../../ui/roster-upload-modal/roster-upload-modal.component';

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
    GenericPagination,
    GenericSpinner,
    RosterTableComponent,
    RosterUploadModalComponent,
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
          <generic-button variant="ghost" size="sm" (click)="goBack()">
            Volver al detalle
          </generic-button>
        </div>
      </header>

      <div class="search-bar">
        <generic-input
          label="Buscar alumno"
          placeholder="Buscar por email institucional"
          [value]="searchTerm()"
          (valueChange)="onSearchChange($event)"
        />
        <p class="search-hint">
          La búsqueda se aplica en tiempo real sobre el email institucional.
        </p>
      </div>

      <main class="roster-section" aria-live="polite">
        @if (uploadNotice(); as notice) {
          <div class="upload-notice">
            <generic-callout tone="success" title="Padrón actualizado">
              <p>{{ notice }}</p>
            </generic-callout>
          </div>
        }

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
              <generic-button variant="primary" size="sm" (click)="openUploadModal()">
                Importar padrón
              </generic-button>
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="isExporting()"
                (click)="exportRoster()"
              >
                {{ isExporting() ? 'Exportando...' : 'Exportar CSV' }}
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
                  variant="primary"
                  size="sm"
                  (click)="openUploadModal()"
                >
                  Importar padrón
                </generic-button>
                <generic-button
                  type="button"
                  variant="ghost"
                  size="sm"
                  [disabled]="isExporting()"
                  (click)="exportRoster()"
                >
                  {{ isExporting() ? 'Exportando...' : 'Exportar CSV' }}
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
            <generic-pagination
              class="pagination"
              [page]="page()"
              (pageChange)="goToPage($event)"
              [pageSize]="pageSize()"
              [pageSizeOptions]="[]"
              [total]="totalElements()"
              noun="alumnos"
            />
          }
        }
      </main>

      @if (isUploadModalOpen()) {
        <app-roster-upload-modal
          [cohortId]="facade.cohortId()"
          (completed)="onUploadCompleted($event)"
          (cancelled)="closeUploadModal()"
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

    .upload-notice {
      margin-bottom: 1rem;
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
      gap: 0.6rem;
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

    .pagination {
      display: block;
      margin-top: 1.5rem;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    @media (max-width: 40rem) {
      .page-header {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortRosterPageComponent {
  readonly facade = inject(RosterFacade);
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

  /** Whether the shared manual/CSV upload modal is visible. */
  readonly isUploadModalOpen = signal(false);

  /** How many times the roster was refetched after an upload; asserted by the specs. */
  readonly rosterReloadCount = signal(0);

  /**
   * Confirmation shown after a successful upload, so the refresh is not silent.
   */
  readonly uploadNotice = signal('');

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
  readonly pageSize = this.facade.pageSize;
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

  goToPage(page: number): void {
    this.facade.goToPage(page);
  }

  reloadRoster(): void {
    this.facade.reload();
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

  /** Opens the shared upload modal so the professor can import students. */
  openUploadModal(): void {
    if (this.canWrite()) {
      this.isUploadModalOpen.set(true);
    }
  }

  /**
   * Refreshes the roster listing after a successful upload.
   *
   * Only refetches when the channel actually added students: a CSV made of
   * duplicates or invalid rows leaves the listing untouched, and an extra
   * request would only cost the professor a loading flash.
   */
  onUploadCompleted(outcome: RosterUploadOutcome): void {
    const addedCount = outcome.result.addedCount;
    if (addedCount > 0) {
      this.rosterReloadCount.update(count => count + 1);
      this.uploadNotice.set(
        outcome.channel === 'CSV'
          ? `Se agregaron ${addedCount} alumnos al padrón. La lista ya está actualizada.`
          : `Se agregó ${outcome.email} al padrón. La lista ya está actualizada.`,
      );
      this.facade.reload();
      return;
    }
    // Both channels report 0 additions for the same reason: the email was
    // already held by the cohort, so nothing was written and the listing is
    // still accurate.
    this.uploadNotice.set(
      outcome.channel === 'CSV'
        ? 'El archivo se procesó pero no agregó alumnos nuevos, así que la lista no cambió.'
        : `${outcome.email} ya estaba en el padrón, así que no se agregó de nuevo y la lista no cambió.`,
    );
  }

  /** Closes the upload modal. */
  closeUploadModal(): void {
    this.isUploadModalOpen.set(false);
  }

  goBack(): void {
    void this.router.navigate(['/courses', this.facade.cohortId()]);
  }
}
