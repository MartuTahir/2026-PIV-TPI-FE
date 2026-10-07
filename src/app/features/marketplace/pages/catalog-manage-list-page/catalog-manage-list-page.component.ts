import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericEmptyState,
  GenericSegmented,
  GenericSegmentedOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { CohortStatus } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  CohortCatalogSummary,
  CohortCatalogSummaryState,
} from '../../data-access/catalog-summary.models';
import { CatalogSummaryService } from '../../data-access/catalog-summary.service';
import { sortCohortsForPicker } from '../../data-access/cohort-picker-order';
import { CohortManageCardSkeletonComponent } from '../../ui/cohort-manage-card-skeleton';
import { VitrinaCardComponent } from '../../ui/vitrina-card';
import { ShopCourseItemComponent } from '../shop-course-item/shop-course-item.component';

/** How the picker is used: managing a cohort's vitrina, or entering its market. */
export type CohortCardMode = 'manage' | 'enter';

const PAGE_SIZE = 10;

export const DEFAULT_HEADING = 'Vitrinas';
export const DEFAULT_SUBTITLE =
  'Lo que cada cohorte puede comprar con sus monedas. Elegí una para publicar o editar ofertas.';

export const STUDENT_HEADING = 'Economía';
export const STUDENT_SUBTITLE =
  'Cada curso tiene su propia vitrina y sus propias monedas. Elegí dónde querés gastar.';

const SCOPE_OPTIONS: GenericSegmentedOption[] = [
  { value: 'active', label: 'Activas' },
  { value: 'all', label: 'Todas' },
];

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
    CohortManageCardSkeletonComponent,
    GenericButton,
    GenericEmptyState,
    GenericSegmented,
    GenericViewToggle,
    ShopCourseItemComponent,
    VitrinaCardComponent,
  ],
  template: `
    <section class="catalog-manage-page">
      <header class="page-header">
        <div class="head-text">
          <h1>{{ headingText() }}</h1>
          <p class="page-subtitle">{{ subtitleText() }}</p>
        </div>
        <div class="head-tools">
          @if (pickerMode() === 'manage') {
            <generic-segmented
              label="Qué cohortes mostrar"
              [options]="scopeOptions"
              [(value)]="scope"
            />
          }
          <generic-view-toggle
            [groupLabel]="'Vista de ' + (pickerMode() === 'manage' ? 'las cohortes' : 'los cursos')"
            [(mode)]="view"
          />
        </div>
      </header>

      <!-- Section nav and cards sit 18px apart, as in the mock; the page grid gap is wider. -->
      <div class="page-body">
        @if (pickerMode() === 'enter') {
          <nav class="tpi-tabs" aria-label="Secciones de Economía">
            <a class="tpi-tab" routerLink="/accounting">
              <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v10" />
                <path
                  d="M15 9.5c-.6-.9-1.7-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.3 0-2.4-.6-3-1.5"
                />
              </svg>
              Billetera
            </a>
            <a class="tpi-tab" routerLink="/marketplace" aria-current="page">
              <svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              Mercado
            </a>
          </nav>
        }

        @if (pickerMode() === 'enter') {
          <!--
            The section is not live in this mode: each card fills its reach on its own and
            would be read card by card. This mounted region announces only the list outcome.
          -->
          <p class="visually-hidden" role="status">{{ statusMessage() }}</p>
        }

        <!-- Not a <main>: the app shell already provides the page's main landmark. -->
        <div class="cohorts-section" [attr.aria-live]="pickerMode() === 'manage' ? 'polite' : null">
          @if (isLoading()) {
            <div
              class="vit-list"
              [attr.data-view]="view()"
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
                icon="chest"
                title="No tenés cohortes activas"
                description="Las cohortes en borrador o archivadas siguen disponibles en la lista completa."
              >
                <generic-button action variant="secondary" size="sm" (click)="scope.set('all')">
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
              class="vit-list"
              [attr.data-view]="view()"
              role="region"
              [attr.aria-label]="
                pickerMode() === 'enter'
                  ? 'Cursos para entrar al mercado'
                  : 'Cohortes disponibles para gestionar'
              "
            >
              @for (cohort of cohorts(); track cohort.id) {
                @if (pickerMode() === 'manage') {
                  <app-vitrina-card
                    [cohort]="cohort"
                    [view]="view()"
                    [summary]="summaryFor(cohort.id)"
                  />
                } @else {
                  <app-shop-course-item [cohort]="cohort" [view]="view()" />
                }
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
        </div>
      </div>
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

    /* ponytail: the redesigned shell's main.content already pads the page like the mock;
       drop this and the host padding once that shell lands in core. */
    :host-context(main.content) {
      padding: 0;
    }

    .catalog-manage-page {
      display: grid;
      gap: 1.75rem;
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 0.75rem 1.5rem;
    }

    h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      /* Mock page heading: the kit's h1 tokens. */
      font-size: var(--fs-h1-px);
      line-height: 1.55;
      letter-spacing: 0.02em;
    }

    :host-context([data-appearance='sober']) h1 {
      font-size: var(--fs-h1);
      line-height: 1.15;
    }

    .page-subtitle {
      margin: 0;
      color: var(--text-muted);
    }

    .head-text {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .head-tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }

    .vit-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
      /* Every row as tall as the tallest card, so cards with less content keep the same size. */
      grid-auto-rows: 1fr;
      gap: 1rem;
    }

    .vit-list[data-view='list'] {
      grid-template-columns: 1fr;
      grid-auto-rows: auto;
      gap: 0.5rem;
    }

    .cohorts-section {
      min-height: 16rem;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    .tab-icon {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The kit styles the selected tab through aria-selected; a link marks the current page instead. */
    .tpi-tab[aria-current='page'] {
      color: var(--accent-primary);
      font-weight: 700;
      border-color: var(--accent-primary-fill);
    }

    .page-body {
      display: grid;
      gap: 1.125rem;
    }

    .tpi-tabs {
      justify-content: center;
      margin-bottom: 0;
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
   * `ACTIVE`. Enter mode always lists `ACTIVE` courses; manage mode follows
   * the {@link scope} switch instead, which starts from this value.
   */
  readonly status = input<CohortStatus | 'ALL'>();

  readonly scopeOptions = SCOPE_OPTIONS;

  /** Which cohorts a professor sees: the route's status decides where it starts. */
  readonly scope = linkedSignal<string>(() => (this.status() === 'ACTIVE' ? 'active' : 'all'));

  readonly view = signal<ViewMode>('cards');

  readonly cohortStatus = computed<CohortStatus | 'ALL'>(() => {
    if (this.pickerMode() === 'enter') {
      return 'ACTIVE';
    }
    return this.scope() === 'active' ? 'ACTIVE' : 'ALL';
  });

  /** Manage mode narrowed to active cohorts: drafts are one switch away. */
  readonly onlyActive = computed(
    () => this.pickerMode() === 'manage' && this.cohortStatus() === 'ACTIVE',
  );

  /** How the listed items are named: `cursos` for students, `cohortes` for professors. */
  readonly noun = computed(() => (this.pickerMode() === 'enter' ? 'cursos' : 'cohortes'));

  /** Current page; the first one again whenever the listed status changes. */
  readonly page = linkedSignal({ source: this.cohortStatus, computation: () => 0 });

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

  /** Outcome of the list in enter mode, read by the mounted status region. */
  readonly statusMessage = computed(() => {
    if (this.isLoading()) return `Cargando tus ${this.noun()}`;
    if (this.error()) return `No pudimos cargar tus ${this.noun()}`;
    if (this.cohorts().length === 0) return 'No tenés cursos activos';
    const total = this.totalElements();
    return `${total} ${total === 1 ? 'curso' : 'cursos'}`;
  });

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
