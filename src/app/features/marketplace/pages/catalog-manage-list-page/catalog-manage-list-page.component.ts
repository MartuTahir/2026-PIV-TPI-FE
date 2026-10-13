import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericSegmented,
  GenericSegmentedOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { EconomyBreadcrumbComponent } from '../../../../core/layout/economy-breadcrumb/economy-breadcrumb.component';
import { EconomyNavComponent } from '../../../../core/layout/economy-nav/economy-nav.component';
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

/** Dictionary keys of the headings; the routes pass them as data and the page translates them. */
export const DEFAULT_HEADING = 'marketplace.misc.list.defaultHeading';
export const DEFAULT_SUBTITLE = 'marketplace.misc.list.defaultSubtitle';

export const STUDENT_HEADING = 'marketplace.misc.list.studentHeading';
export const STUDENT_SUBTITLE = 'marketplace.misc.list.studentSubtitle';

const SCOPE_VALUES = ['active', 'all'] as const;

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
    EconomyBreadcrumbComponent,
    EconomyNavComponent,
    CohortManageCardSkeletonComponent,
    GenericButton,
    GenericEmptyState,
    GenericSegmented,
    GenericViewToggle,
    ShopCourseItemComponent,
    TPipe,
    VitrinaCardComponent,
  ],
  template: `
    <section class="catalog-manage-page">
      @if (pickerMode() === 'enter') {
        <app-economy-breadcrumb [section]="{ label: marketLabel(), href: '/marketplace' }" />
      }

      <header class="page-header">
        <div class="head-text">
          <h1>{{ headingText() }}</h1>
          <p class="page-subtitle">{{ subtitleText() }}</p>
        </div>
        <div class="head-tools">
          @if (pickerMode() === 'manage') {
            <generic-segmented
              [label]="'marketplace.misc.list.scopeLabel' | t"
              [options]="scopeOptions()"
              [(value)]="scope"
            />
          }
          <generic-view-toggle
            [groupLabel]="
              (pickerMode() === 'manage'
                ? 'marketplace.misc.list.viewCohorts'
                : 'marketplace.misc.list.viewCourses'
              ) | t
            "
            [(mode)]="view"
          />
        </div>
      </header>

      <!-- Section nav and cards sit 18px apart, as in the mock; the page grid gap is wider. -->
      <div class="page-body">
        @if (pickerMode() === 'enter') {
          <app-economy-nav current="market" />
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
              [attr.aria-label]="'marketplace.misc.list.loadingAria' | t: { noun: noun() }"
              aria-busy="true"
            >
              @for (placeholder of skeletons; track placeholder) {
                <app-cohort-manage-card-skeleton />
              }
            </div>
          } @else if (error()) {
            <generic-empty-state
              [title]="'marketplace.misc.list.loadFailedTitle' | t: { noun: noun() }"
              [description]="'marketplace.misc.list.loadFailedDescription' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="reload()">
                {{ 'marketplace.misc.list.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (cohorts().length === 0) {
            @if (pickerMode() === 'enter') {
              <generic-empty-state
                [title]="'marketplace.misc.list.noCoursesTitle' | t"
                [description]="'marketplace.misc.list.noCoursesDescription' | t"
              >
                <generic-button action variant="gold" size="sm" routerLink="/roadmap/student">
                  {{ 'marketplace.misc.list.toMyClasses' | t }}
                </generic-button>
              </generic-empty-state>
            } @else if (onlyActive()) {
              <generic-empty-state
                icon="chest"
                [title]="'marketplace.misc.list.noActiveTitle' | t"
                [description]="'marketplace.misc.list.noActiveDescription' | t"
              >
                <generic-button action variant="secondary" size="sm" (click)="scope.set('all')">
                  {{ 'marketplace.misc.list.seeAll' | t }}
                </generic-button>
              </generic-empty-state>
            } @else {
              <generic-empty-state
                [title]="'marketplace.misc.list.noCohortsTitle' | t"
                [description]="'marketplace.misc.list.noCohortsDescription' | t"
              >
                <generic-button action variant="gold" size="sm" routerLink="/courses">
                  {{ 'marketplace.misc.list.toMyCourses' | t }}
                </generic-button>
              </generic-empty-state>
            }
          } @else {
            <div
              class="vit-list"
              [attr.data-view]="view()"
              role="region"
              [attr.aria-label]="
                (pickerMode() === 'enter'
                  ? 'marketplace.misc.list.regionEnter'
                  : 'marketplace.misc.list.regionManage'
                ) | t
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
              <nav
                class="pagination-bar"
                [attr.aria-label]="'marketplace.misc.list.paginationAria' | t: { noun: noun() }"
              >
                <span class="pagination-info">
                  {{
                    'marketplace.misc.list.pageInfo'
                      | t
                        : {
                            page: page() + 1,
                            pages: totalPages(),
                            total: totalElements(),
                            noun: noun(),
                          }
                  }}
                </span>
                <div class="pagination-buttons">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() === 0"
                    [attr.aria-label]="'marketplace.misc.list.previousAria' | t"
                    (click)="prevPage()"
                  >
                    {{ 'marketplace.misc.list.previous' | t }}
                  </generic-button>
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [disabled]="page() >= totalPages() - 1"
                    [attr.aria-label]="'marketplace.misc.list.nextAria' | t"
                    (click)="nextPage()"
                  >
                    {{ 'marketplace.misc.list.next' | t }}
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

    .page-body {
      display: grid;
      gap: 1.125rem;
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
  private readonly i18n = inject(I18nPort);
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

  readonly headingText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.heading() ?? DEFAULT_HEADING);
  });

  readonly subtitleText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.subtitle() ?? DEFAULT_SUBTITLE);
  });

  protected readonly marketLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.misc.list.market');
  });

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

  readonly scopeOptions = computed((): GenericSegmentedOption[] => {
    this.i18n.lang();
    return SCOPE_VALUES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.misc.list.scope${value === 'active' ? 'Active' : 'All'}`),
    }));
  });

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
  readonly noun = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.pickerMode() === 'enter'
        ? 'marketplace.misc.list.nounCourses'
        : 'marketplace.misc.list.nounCohorts',
    );
  });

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
    this.i18n.lang();
    if (this.isLoading())
      return this.i18n.t('marketplace.misc.list.loadingAria', { noun: this.noun() });
    if (this.error())
      return this.i18n.t('marketplace.misc.list.loadFailedTitle', { noun: this.noun() });
    if (this.cohorts().length === 0) return this.i18n.t('marketplace.misc.list.noCoursesTitle');
    const total = this.totalElements();
    return this.i18n.t(
      total === 1
        ? 'marketplace.misc.list.statusCourseOne'
        : 'marketplace.misc.list.statusCourseMany',
      {
        total,
      },
    );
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
