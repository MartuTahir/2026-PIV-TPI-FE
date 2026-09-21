import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import { CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortCardComponent } from '../../ui/cohort-card/cohort-card.component';
import { CourseBaseFormModalComponent } from '../../ui/course-base-form-modal/course-base-form-modal.component';

const DEFAULT_INSTITUTION_NAME = 'Universidad Tecnológica Nacional';

function backendErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const body: unknown = error.error;
  if (typeof body !== 'object' || body === null || !('message' in body)) return fallback;
  return typeof body.message === 'string' ? body.message : fallback;
}

/**
 * Home page for professors ("Mis Cursos").
 * Displays cohort cards filtered by lifecycle state (DRAFT, ACTIVE, ARCHIVED),
 * with accessible keyboard navigation (Tab), screen reader aria-labels, and role-based actions.
 */
@Component({
  selector: 'app-course-list-page',
  standalone: true,
  imports: [
    CohortCardComponent,
    CourseBaseFormModalComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericTabs,
  ],
  template: `
    <section class="course-page">
      <header class="page-header">
        <div class="page-titles">
          <h1>Mis Cursos</h1>
          <p class="page-subtitle">
            Visualizá y gestioná las cohortes a las que estás asociado según tus permisos.
          </p>
        </div>
        <generic-button
          variant="cyan"
          [disabled]="isLoadingInstitution()"
          (click)="openCreateModal()"
        >
          {{ isLoadingInstitution() ? 'Cargando...' : 'Crear curso base' }}
        </generic-button>
      </header>

      @if (institutionLookupError()) {
        <generic-callout tone="red" title="No se pudo cargar la institución">
          <p>{{ institutionLookupError() }}</p>
        </generic-callout>
      }

      @if (createdCourseName()) {
        <generic-callout tone="green" title="Curso base creado">
          <p>“{{ createdCourseName() }}” se creó correctamente.</p>
        </generic-callout>
      }

      <!-- Status Filter Tabs (WAI-ARIA accessible via Tab and Arrow keys) -->
      <nav class="filter-tabs-nav" aria-label="Filtro de cohortes por estado">
        <generic-tabs
          [tabs]="tabs"
          [activeId]="selectedTab()"
          (activeIdChange)="onTabChange($event)"
        />
      </nav>

      <!-- Cohorts Grid & UI States -->
      <main class="cohorts-section" aria-live="polite">
        @if (cohortsResource.isLoading()) {
          <div class="state-container" aria-label="Cargando cohortes">
            <generic-spinner label="Cargando tus cursos y cohortes..." />
          </div>
        } @else if (cohortsResource.error()) {
          <generic-callout tone="red" title="Error al cargar las cohortes">
            <p>
              No se pudieron obtener las cohortes asignadas. Verificá que el backend esté activo.
            </p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="cohortsResource.reload()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        } @else if (cohorts().length === 0) {
          <generic-empty-state
            title="No se encontraron cohortes"
            [description]="emptyStateDescription()"
          />
        } @else {
          <div class="cohorts-grid" role="region" aria-label="Listado de cohortes del profesor">
            @for (cohort of cohorts(); track cohort.id) {
              <app-cohort-card
                [cohort]="cohort"
                (viewCohort)="onViewCohort($event)"
                (manageCohort)="onManageCohort($event)"
              />
            }
          </div>

          @if (totalPages() > 1) {
            <nav class="pagination-bar" aria-label="Paginación de cohortes">
              <span class="pagination-info">
                Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }} cohortes)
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

    @if (isCreateModalOpen()) {
      <app-course-base-form-modal
        [institutionId]="institutionId()!"
        [submitting]="isSubmitting()"
        [requestError]="requestError()"
        (submitted)="createCourseBase($event)"
        (cancelled)="closeCreateModal()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
      background-color: var(--bg-app);
      min-height: 100vh;
      color: var(--text-primary);
    }

    .course-page {
      display: grid;
      gap: 1.75rem;
      max-width: 78rem;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle, #c4b396);
    }

    .page-titles {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    h1,
    .page-subtitle,
    generic-callout p {
      margin: 0;
    }

    h1 {
      color: var(--text-primary, #16130f);
      font-family: var(--font-retro);
      font-size: clamp(1.5rem, 3.5vw, 2.25rem);
      letter-spacing: -0.02em;
    }

    .page-subtitle {
      color: var(--text-muted, #3a342c);
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.95rem;
    }

    .filter-tabs-nav {
      margin-bottom: 0.5rem;
    }

    .filter-tabs-nav ::ng-deep .tablist {
      scrollbar-width: none; /* Firefox */
      -ms-overflow-style: none; /* IE/Edge */
      border-bottom: 2px solid var(--border-subtle, #3a3b3e);
    }

    .filter-tabs-nav ::ng-deep .tablist::-webkit-scrollbar {
      display: none; /* Chrome, Safari, Edge */
    }

    .filter-tabs-nav ::ng-deep .tab.active {
      position: relative;
      z-index: 2;
      color: var(--color-cyan, var(--accent-secondary-fill, #00e5ff)) !important;
      border-bottom: 3px solid var(--color-cyan, var(--accent-secondary-fill, #00e5ff)) !important;
      margin-bottom: -2px !important;
    }

    .cohorts-section {
      min-height: 16rem;
    }

    .state-container {
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 4rem 1rem;
    }

    .retry-action {
      margin-top: 0.75rem;
    }

    .cohorts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(21rem, 1fr));
      gap: 1.5rem;
      align-items: stretch;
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
export class CourseListPageComponent {
  private readonly service = inject(CoursesService);
  private readonly router = inject(Router);

  readonly tabs: GenericTabItem[] = [
    { id: 'ACTIVE', label: 'Activas' },
    { id: 'DRAFT', label: 'Borradores' },
    { id: 'ARCHIVED', label: 'Archivadas' },
    { id: 'ALL', label: 'Todas' },
  ];

  readonly selectedTab = signal<string>('ACTIVE');
  readonly page = signal<number>(0);
  readonly pageSize = signal<number>(10);

  readonly cohortsResource = this.service.getMyCohortsResource(
    () => this.selectedTab() as CohortStatus | 'ALL',
    () => this.page(),
    () => this.pageSize(),
  );

  readonly cohorts = computed<CourseCohortItem[]>(() => {
    return this.cohortsResource.value()?.content ?? [];
  });

  readonly totalElements = computed<number>(() => {
    return this.cohortsResource.value()?.totalElements ?? 0;
  });

  readonly totalPages = computed<number>(() => {
    return this.cohortsResource.value()?.totalPages ?? 0;
  });

  readonly emptyStateDescription = computed<string>(() => {
    switch (this.selectedTab()) {
      case 'ACTIVE':
        return 'No tenés cohortes activas asociadas actualmente.';
      case 'DRAFT':
        return 'No tenés cohortes en estado borrador.';
      case 'ARCHIVED':
        return 'No tenés cohortes archivadas.';
      default:
        return 'No tenés ninguna cohorte asociada a tu cuenta docente.';
    }
  });

  // Modal & Course Base state
  readonly isCreateModalOpen = signal(false);
  readonly isLoadingInstitution = signal(false);
  readonly isSubmitting = signal(false);
  readonly institutionId = signal<string | null>(null);
  readonly institutionLookupError = signal('');
  readonly requestError = signal('');
  readonly createdCourseName = signal('');

  onTabChange(tabId: string): void {
    this.selectedTab.set(tabId);
    this.page.set(0);
  }

  nextPage(): void {
    if (this.page() < this.totalPages() - 1) {
      this.page.update(p => p + 1);
    }
  }

  prevPage(): void {
    if (this.page() > 0) {
      this.page.update(p => p - 1);
    }
  }

  /** Navigates to the cohort detail overview page. */
  onViewCohort(cohort: CourseCohortItem): void {
    void this.router.navigate(['/courses', cohort.id]);
  }

  /** Navigates to manage cohort context (currently routes to cohort view pending subroutes). */
  onManageCohort(cohort: CourseCohortItem): void {
    void this.router.navigate(['/courses', cohort.id]);
  }

  openCreateModal(): void {
    this.requestError.set('');
    this.createdCourseName.set('');
    this.institutionLookupError.set('');
    if (this.institutionId()) {
      this.isCreateModalOpen.set(true);
      return;
    }

    this.isLoadingInstitution.set(true);
    this.service
      .getInstitutionByName(DEFAULT_INSTITUTION_NAME)
      .pipe(finalize(() => this.isLoadingInstitution.set(false)))
      .subscribe({
        next: institution => {
          this.institutionId.set(institution.id);
          this.isCreateModalOpen.set(true);
        },
        error: (error: HttpErrorResponse) => {
          this.institutionLookupError.set(
            backendErrorMessage(error, 'Revisá que el backend esté activo.'),
          );
        },
      });
  }

  closeCreateModal(): void {
    if (!this.isSubmitting()) this.isCreateModalOpen.set(false);
  }

  createCourseBase(payload: CreateCourseBaseRequest): void {
    this.isSubmitting.set(true);
    this.requestError.set('');
    this.service
      .createCourseBase(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: courseBase => {
          this.createdCourseName.set(courseBase.name);
          this.isCreateModalOpen.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.requestError.set(
            backendErrorMessage(
              error,
              'Revisá que el backend esté activo y que la institución exista.',
            ),
          );
        },
      });
  }
}
