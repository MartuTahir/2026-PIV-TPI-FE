import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericEmptyState, GenericIcon } from '@2026-p4-fe/ui';

import { CohortStatus } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  CohortCatalogSummary,
  CohortCatalogSummaryState,
} from '../../data-access/catalog-summary.models';
import { CatalogSummaryService } from '../../data-access/catalog-summary.service';
import { sortCohortsForPicker } from '../../data-access/cohort-picker-order';
import { CohortCardMode, CohortManageCardComponent } from '../../ui/cohort-manage-card';
import { CohortManageCardSkeletonComponent } from '../../ui/cohort-manage-card-skeleton';

const PAGE_SIZE = 10;

export const DEFAULT_HEADING = 'Gestionar vitrinas';
export const DEFAULT_SUBTITLE =
  'Todas tus cohortes, en cualquier estado: elegí una para administrar su vitrina de recompensas.';
export const ACTIVE_SUBTITLE =
  'Tus cohortes activas. Las que están en borrador o archivadas se ven en "Ver todas las cohortes".';

/**
 * Course picker of the marketplace, for every role. In `manage` mode (a
 * professor) it lists their cohorts to manage each vitrina: only the ACTIVE
 * ones at `/marketplace`, ALL of them, across every status, at
 * `/marketplace/manage` (where a draft cohort is reachable, regardless of the
 * Courses screen's own filter state); each page links to the other. In
 * `enter` mode (any other role at `/marketplace`) it lists the user's ACTIVE
 * courses, to enter their market. The route data sets the mode, the status
 * and the heading of each entry point.
 */
@Component({
  selector: 'app-catalog-manage-list-page',
  standalone: true,
  imports: [
    RouterLink,
    CohortManageCardComponent,
    CohortManageCardSkeletonComponent,
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
  ],
  template: `
    <section class="catalog-manage-page" [class.student-mode]="pickerMode() === 'enter'">
      <header class="page-header" [class.student-header]="pickerMode() === 'enter'">
        @if (pickerMode() === 'enter') {
          <div class="market-hero-pill">
            <generic-badge tone="gold" appearance="solid" size="sm">
              <span class="badge-content">
                <generic-icon name="chest" [size]="14" />
                MERCADO DEL ALUMNO
              </span>
            </generic-badge>
          </div>
        }
        <h1>{{ headingText() }}</h1>
        <p class="page-subtitle">{{ subtitleText() }}</p>
        @if (pickerMode() === 'manage') {
          <nav class="scope-link" aria-label="Alcance de la lista">
            @if (onlyActive()) {
              <generic-button variant="ghost" size="sm" routerLink="/marketplace/manage">
                Ver todas las cohortes
              </generic-button>
            } @else {
              <generic-button variant="ghost" size="sm" routerLink="/marketplace">
                Ver solo las activas
              </generic-button>
            }
          </nav>
        }
      </header>

      <main class="cohorts-section" aria-live="polite">
        @if (isLoading()) {
          <div
            class="cohorts-grid"
            role="status"
            [attr.aria-label]="'Cargando tus ' + noun()"
            aria-busy="true"
          >
            @for (placeholder of skeletons; track placeholder) {
              <app-cohort-manage-card-skeleton />
            }
          </div>
        } @else if (error()) {
          <generic-empty-state
            [title]="'No pudimos cargar tus ' + noun()"
            description="Revisá tu conexión e intentá de nuevo."
          >
            <generic-button action variant="ghost" size="sm" (click)="reload()">
              Reintentar
            </generic-button>
          </generic-empty-state>
        } @else if (cohorts().length === 0) {
          @if (pickerMode() === 'enter') {
            <generic-empty-state
              title="No tenés cursos activos"
              description="Cuando estés inscripto en un curso, vas a poder entrar a su mercado desde acá."
            >
              <generic-button action variant="gold" size="sm" routerLink="/roadmap/student">
                Ir a mis clases
              </generic-button>
            </generic-empty-state>
          } @else if (onlyActive()) {
            <generic-empty-state
              title="No tenés cohortes activas"
              description="Las cohortes en borrador o archivadas siguen disponibles en la lista completa."
            >
              <generic-button action variant="gold" size="sm" routerLink="/marketplace/manage">
                Ver todas las cohortes
              </generic-button>
            </generic-empty-state>
          } @else {
            <generic-empty-state
              title="No tenés cohortes asociadas"
              description="Todavía no tenés ninguna cohorte para gestionar."
            >
              <generic-button action variant="gold" size="sm" routerLink="/courses">
                Ir a mis cursos
              </generic-button>
            </generic-empty-state>
          }
        } @else {
          <div
            class="cohorts-grid"
            role="region"
            [attr.aria-label]="
              pickerMode() === 'enter'
                ? 'Cursos para entrar al mercado'
                : 'Cohortes disponibles para gestionar'
            "
          >
            @for (cohort of cohorts(); track cohort.id) {
              <app-cohort-manage-card
                [cohort]="cohort"
                [mode]="pickerMode()"
                [summary]="summaryFor(cohort.id)"
              />
            }
          </div>

          @if (totalPages() > 1) {
            <nav class="pagination-bar" [attr.aria-label]="'Paginación de ' + noun()">
              <span class="pagination-info">
                Página {{ page() + 1 }} de {{ totalPages() }} ({{ totalElements() }} {{ noun() }})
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
      color: var(--text-primary);
    }

    .catalog-manage-page {
      display: grid;
      gap: 1.75rem;
      max-width: 78rem;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      padding-bottom: 1.25rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: clamp(1.5rem, 3.5vw, 2.25rem);
    }

    .page-subtitle {
      margin: 0;
      color: var(--text-muted);
    }

    .scope-link {
      margin-top: 0.5rem;
    }

    .cohorts-section {
      min-height: 16rem;
    }

    .cohorts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
      gap: 1.5rem;
      align-items: stretch;
    }

    .student-header {
      border-bottom-color: color-mix(in srgb, var(--accent-gold) 30%, var(--border-subtle));
    }

    .market-hero-pill {
      margin-bottom: 0.25rem;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.05em;
    }

    .student-mode .cohorts-grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
      gap: 1.75rem;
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
      .pagination-bar {
        flex-direction: column;
        gap: 0.75rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogManageListPageComponent {
  private readonly coursesService = inject(CoursesService);
  private readonly catalogSummaryService = inject(CatalogSummaryService);

  /**
   * Page heading, set per entry point through the route data. The router's
   * input binding runs in `alwaysUndefined` mode and sets `undefined` when a
   * route has no such data key, which would override an `input()` default, so
   * the fallback lives in {@link headingText} instead.
   */
  readonly heading = input<string>();

  /** Line under the heading, set per entry point through the route data. */
  readonly subtitle = input<string>();

  readonly headingText = computed(() => this.heading() ?? DEFAULT_HEADING);

  readonly subtitleText = computed(() => this.subtitle() ?? DEFAULT_SUBTITLE);

  /**
   * `manage` lists every cohort a professor teaches, to manage its vitrina;
   * `enter` lists the user's active courses, to enter their market. Both read
   * GET /course/course-cohorts/me, which answers every role.
   */
  readonly mode = input<CohortCardMode>();

  /** {@link mode} with its `manage` fallback (see {@link heading} for why). */
  readonly pickerMode = computed<CohortCardMode>(() => this.mode() ?? 'manage');

  /**
   * Status filter bound from route data: a professor's `/marketplace` sets
   * `ACTIVE`. When the route does not set it, enter mode lists `ACTIVE`
   * courses and manage mode lists `ALL` cohorts, so those two defaults live
   * only in {@link cohortStatus}.
   */
  readonly status = input<CohortStatus | 'ALL'>();

  readonly cohortStatus = computed<CohortStatus | 'ALL'>(() => {
    const explicit = this.status();
    if (explicit) {
      return explicit;
    }
    return this.pickerMode() === 'enter' ? 'ACTIVE' : 'ALL';
  });

  /** Manage mode narrowed to active cohorts: drafts are one link away. */
  readonly onlyActive = computed(
    () => this.pickerMode() === 'manage' && this.cohortStatus() === 'ACTIVE',
  );

  /** How the listed items are named: `cursos` for students, `cohortes` for professors. */
  readonly noun = computed(() => (this.pickerMode() === 'enter' ? 'cursos' : 'cohortes'));

  readonly page = signal(0);

  /** Placeholder cards shown while the cohorts load. */
  readonly skeletons = [0, 1, 2];

  private readonly cohortsResource = this.coursesService.getMyCohortsResource(
    () => this.cohortStatus(),
    () => this.page(),
    () => PAGE_SIZE,
  );

  /**
   * Cohorts of the current page. In enter mode (students), strictly ACTIVE only (drafts and archived are excluded).
   * In manage mode, active first, then drafts, then archived.
   */
  readonly cohorts = computed(() => {
    const raw = this.cohortsResource.value()?.content ?? [];
    if (this.pickerMode() === 'enter') {
      return raw.filter(cohort => cohort.status === 'ACTIVE');
    }
    return sortCohortsForPicker(raw);
  });
  readonly totalElements = computed(() => this.cohortsResource.value()?.totalElements ?? 0);
  readonly totalPages = computed(() => this.cohortsResource.value()?.totalPages ?? 0);
  readonly isLoading = computed(() => this.cohortsResource.isLoading());
  readonly error = computed(() => this.cohortsResource.error());

  /**
   * Vitrina figures of the cohorts on the current page, in a single request.
   * Only professors manage vitrinas, so enter mode asks for nothing.
   */
  private readonly summaryResource = this.catalogSummaryService.summaryResource(() =>
    this.pickerMode() === 'manage' ? this.cohorts().map(cohort => cohort.id) : [],
  );

  private readonly summariesByCourse = computed(() => {
    const byCourse = new Map<string, CohortCatalogSummary>();
    for (const summary of this.summaryResource.value() ?? []) {
      byCourse.set(summary.courseId, summary);
    }
    return byCourse;
  });

  /**
   * Summary for one card: `undefined` while loading, the figures when they
   * arrived, `null` when the request failed or left the cohort out. A failed
   * summary never blocks the list.
   */
  summaryFor(cohortId: string): CohortCatalogSummaryState {
    if (this.summaryResource.error()) {
      return null;
    }
    if (this.summaryResource.isLoading() || !this.summaryResource.hasValue()) {
      return undefined;
    }
    return this.summariesByCourse().get(cohortId) ?? null;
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

  reload(): void {
    this.cohortsResource.reload();
  }
}
