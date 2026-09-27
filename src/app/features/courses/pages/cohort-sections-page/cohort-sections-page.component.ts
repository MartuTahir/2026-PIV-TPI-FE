import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  SECTIONS_PAGE_SIZE,
  SectionResponse,
  toSectionPaginatedResponse,
} from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionCardComponent } from '../../ui/section-card/section-card.component';

/**
 * Container page listing the sections of the active cohort (US #2197 — T1).
 *
 * Consumes the real API, renders loading/empty/error/success states, paginates
 * server-side (up to 50 per page) while preserving the cohort context, and hides
 * every write action from PROFESOR_LECTURA users.
 */
@Component({
  selector: 'app-cohort-sections-page',
  standalone: true,
  imports: [SectionCardComponent, GenericButton, GenericCallout, GenericEmptyState, GenericSpinner],
  template: `
    <section class="sections-page">
      <header class="page-header">
        <div class="page-titles">
          <h1>Secciones</h1>
          <p class="page-subtitle">
            Organizá el contenido de la cohorte. Las secciones dadas de baja no se muestran.
          </p>
        </div>
        @if (canWrite()) {
          <generic-button variant="cyan" (click)="onCreateSection()">Nueva sección</generic-button>
        }
      </header>

      @if (createNotice()) {
        <generic-callout tone="gold" title="Disponible próximamente">
          <p>La creación de secciones se habilita en la siguiente entrega (T2).</p>
        </generic-callout>
      }

      <main class="sections-body" aria-live="polite">
        @if (isLoading()) {
          <div class="state-container" aria-label="Cargando secciones" aria-busy="true">
            <generic-spinner label="Cargando secciones de la cohorte..." />
          </div>
        } @else if (error()) {
          <generic-callout tone="red" title="Error al cargar las secciones">
            <p>No se pudieron obtener las secciones. Verificá que el backend esté activo.</p>
            <div class="retry-action">
              <generic-button variant="ghost" size="sm" (click)="reload()">
                Reintentar
              </generic-button>
            </div>
          </generic-callout>
        } @else if (sections().length === 0) {
          <generic-empty-state
            title="No hay secciones todavía"
            description="Esta cohorte aún no tiene secciones activas."
          />
        } @else {
          <div class="sections-grid" role="region" aria-label="Listado de secciones de la cohorte">
            @for (section of sections(); track section.id) {
              <app-section-card [section]="section" (viewSection)="onViewSection($event)" />
            }
          </div>

          @if (totalPages() > 1) {
            <nav class="pagination-bar" aria-label="Paginación de secciones">
              <span class="pagination-info">
                Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }} secciones)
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
    }

    .sections-page {
      display: grid;
      gap: 1.5rem;
    }

    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .page-titles {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: clamp(1.35rem, 3vw, 2rem);
    }

    .page-subtitle {
      margin: 0;
      color: var(--text-muted);
      font-size: 0.95rem;
    }

    .sections-body {
      min-height: 14rem;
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

    .sections-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
      gap: 1.25rem;
      align-items: stretch;
    }

    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 1.5rem;
      margin-top: 1.5rem;
      border-top: 1px solid var(--border-subtle);
      font-size: 0.875rem;
      color: var(--text-muted);
    }

    .pagination-buttons {
      display: flex;
      gap: 0.5rem;
    }

    @media (max-width: 40rem) {
      .page-header,
      .pagination-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 0.75rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSectionsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(SectionsService);
  private readonly router = inject(Router);

  /** Active cohort identifier resolved from the layout context. */
  readonly cohortId = computed<string | undefined>(() => this.facade.cohort()?.id);

  /** Whether the authenticated professor can perform write actions. */
  readonly canWrite = this.facade.canWrite;

  /** Zero-based page index for the sections listing. */
  readonly page = signal(0);
  private readonly pageSize = SECTIONS_PAGE_SIZE;

  /** Informational notice shown when the (T2) create action is triggered. */
  readonly createNotice = signal(false);

  private readonly resource = this.service.listCohortSections(
    () => this.cohortId(),
    () => this.page(),
    () => this.pageSize,
  );

  private readonly paginated = computed(() => toSectionPaginatedResponse(this.resource.value()));

  readonly sections = computed<SectionResponse[]>(() => this.paginated().data);
  readonly totalPages = computed<number>(() => this.paginated().pagination.totalPages);
  readonly totalElements = computed<number>(() => this.paginated().pagination.totalItems);
  readonly isLoading = this.resource.isLoading;
  readonly error = this.resource.error;

  constructor() {
    // Reset pagination whenever the active cohort changes to keep context consistent.
    effect(() => {
      this.cohortId();
      this.page.set(0);
    });
  }

  nextPage(): void {
    if (this.page() < this.totalPages() - 1) {
      this.page.update(current => current + 1);
    }
  }

  prevPage(): void {
    if (this.page() > 0) {
      this.page.update(current => current - 1);
    }
  }

  reload(): void {
    this.resource.reload();
  }

  onViewSection(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
    }
  }

  onCreateSection(): void {
    // Placeholder for T2 (alta/edición). Guarded by canWrite so it never
    // appears for PROFESOR_LECTURA users.
    this.createNotice.set(true);
  }
}
