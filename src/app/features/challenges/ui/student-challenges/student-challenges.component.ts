import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBreadcrumb,
  GenericButton,
  GenericEmptyState,
  GenericIconButton,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import {
  StudentChallengeItem,
  StudentChallengeSort,
  StudentChallengeStatus,
  filterStudentChallenges,
} from '../../types/student-challenges.models';
import { StudentChallengeCardComponent } from '../student-challenge-card/student-challenge-card.component';

/**
 * Presentational coordinator for the student challenges view.
 * Features tabs by enrolled cohort, toolbar filters, grid/list view toggle, and pagination.
 */
@Component({
  selector: 'app-student-challenges',
  standalone: true,
  imports: [
    GenericBreadcrumb,
    GenericButton,
    GenericEmptyState,
    GenericIconButton,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTabs,
    GenericText,
    GenericTitle,
    StudentChallengeCardComponent,
    TPipe,
  ],
  template: `
    <generic-breadcrumb
      [items]="breadcrumbTrail"
      [showHome]="true"
      homeLabel="Inicio"
      navLabel="Miga de pan"
      (homeClick)="goHome()"
    />

    <header class="page-head">
      <div>
        <generic-title [level]="1">{{ 'studentChallenges.title' | t }}</generic-title>
        <generic-text [muted]="true">
          {{ 'studentChallenges.subtitle' | t }}
        </generic-text>
      </div>

      <div
        class="metrics-bar"
        role="region"
        [attr.aria-label]="'studentChallenges.summary.ariaLabel' | t"
      >
        <div class="metric-item">
          <span class="metric-value">{{ metrics().total }}</span>
          <span class="metric-label">{{ 'studentChallenges.summary.total' | t }}</span>
        </div>
        <div class="metric-divider" aria-hidden="true"></div>
        <div class="metric-item pending">
          <span class="metric-value">{{ metrics().pending }}</span>
          <span class="metric-label">{{ 'studentChallenges.summary.pending' | t }}</span>
        </div>
        <div class="metric-divider" aria-hidden="true"></div>
        <div class="metric-item in-progress">
          <span class="metric-value">{{ metrics().inProgress }}</span>
          <span class="metric-label">{{ 'studentChallenges.summary.inProgress' | t }}</span>
        </div>
        <div class="metric-divider" aria-hidden="true"></div>
        <div class="metric-item passed">
          <span class="metric-value">{{ metrics().passed }}</span>
          <span class="metric-label">{{ 'studentChallenges.summary.passed' | t }}</span>
        </div>
      </div>
    </header>

    @if (error()) {
      <generic-empty-state
        [title]="'studentChallenges.error.title' | t"
        [description]="error() ?? ('studentChallenges.error.desc' | t)"
      >
        <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
          {{ 'studentChallenges.error.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else {
      <!-- Course Cohort Tabs Navigation with Scroll Indicators & Fade -->
      <nav class="cohort-tabs-nav" [attr.aria-label]="'studentChallenges.tabs.ariaLabel' | t">
        <div
          class="tabs-scroll-wrapper"
          [class.has-scroll-left]="canScrollLeft()"
          [class.has-scroll-right]="canScrollRight()"
        >
          @if (canScrollLeft()) {
            <button
              genericIconButton
              size="sm"
              type="button"
              class="tabs-scroll-btn scroll-btn-left"
              [attr.aria-label]="'studentChallenges.tabs.scrollLeft' | t"
              (click)="scrollTabs('left')"
            >
              <svg
                class="scroll-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          }

          <div #tabsContainer class="tabs-container">
            <generic-tabs
              [tabs]="cohortTabs()"
              [activeId]="activeCohortId()"
              (activeIdChange)="onCohortTabChange($event)"
            />
          </div>

          @if (canScrollRight()) {
            <button
              genericIconButton
              size="sm"
              type="button"
              class="tabs-scroll-btn scroll-btn-right"
              [attr.aria-label]="'studentChallenges.tabs.scrollRight' | t"
              (click)="scrollTabs('right')"
            >
              <svg
                class="scroll-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          }
        </div>
      </nav>

      <!-- Toolbar: Search & Filters -->
      <div class="toolbar">
        <div class="toolbar-search">
          <generic-search-field
            [label]="'studentChallenges.toolbar.searchLabel' | t"
            [placeholder]="'studentChallenges.toolbar.searchPlaceholder' | t"
            [clearLabel]="'studentChallenges.toolbar.clearSearch' | t"
            size="sm"
            [value]="searchQuery()"
            (valueChange)="onSearchChange($event)"
          />
        </div>

        <div class="toolbar-filters">
          <generic-select
            [label]="'studentChallenges.toolbar.statusLabel' | t"
            [options]="statusOptions"
            [value]="statusFilter()"
            (valueChange)="onStatusChange($event)"
          />

          <generic-select
            [label]="'studentChallenges.toolbar.typeLabel' | t"
            [options]="typeOptions"
            [value]="typeFilter()"
            (valueChange)="onTypeChange($event)"
          />
        </div>
      </div>

      <!-- Main Content Area: List View Only -->
      <div [attr.aria-busy]="isLoading()">
        @if (isLoading()) {
          <div class="skeleton-list" aria-hidden="true">
            @for (placeholder of [0, 1, 2, 3, 4]; track placeholder) {
              <div class="skeleton-item">
                <generic-skeleton variant="card" />
              </div>
            }
          </div>
        } @else if (filteredChallenges().length === 0) {
          @if (hasActiveFilters()) {
            <generic-empty-state
              [title]="'studentChallenges.empty.filteredTitle' | t"
              [description]="'studentChallenges.empty.filteredDesc' | t"
            >
              <generic-button action variant="quiet" size="sm" (click)="resetFilters()">
                {{ 'studentChallenges.empty.clearFilters' | t }}
              </generic-button>
            </generic-empty-state>
          } @else {
            <generic-empty-state
              [title]="'studentChallenges.empty.noChallengesTitle' | t"
              [description]="'studentChallenges.empty.noChallengesDesc' | t"
            />
          }
        } @else {
          <div class="challenges-list" role="region" aria-live="polite">
            @for (item of paginatedChallenges(); track item.id) {
              <app-student-challenge-card
                [challenge]="item"
                (action)="openChallenge.emit($event)"
              />
            }
          </div>
        }

        <!-- Pagination -->
        @if (!isLoading() && filteredChallenges().length > pageSize()) {
          <div class="pagination">
            <generic-pagination
              [page]="page()"
              (pageChange)="onPageChange($event)"
              [pageSize]="pageSize()"
              [pageSizeOptions]="[]"
              [total]="filteredChallenges().length"
              [noun]="'studentChallenges.noun' | t"
            />
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .page-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1.5rem;
      flex-wrap: wrap;
      margin: 1rem 0 1.5rem;
    }

    .metrics-bar {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.65rem 1.25rem;
      border-radius: 8px;
      background: var(--tpi-surface, rgba(255, 255, 255, 0.04));
      border: 1px solid var(--tpi-border, rgba(255, 255, 255, 0.1));
    }

    .metric-item {
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .metric-value {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--tpi-text, #f0f0f0);
    }

    .metric-label {
      font-size: 0.725rem;
      color: var(--tpi-text-secondary, #a0a0a0);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .metric-item.pending .metric-value {
      color: var(--tpi-warning, #ffd700);
    }

    .metric-item.in-progress .metric-value {
      color: var(--tpi-primary, #00d4ff);
    }

    .metric-item.passed .metric-value {
      color: var(--tpi-success, #00e676);
    }

    .metric-divider {
      width: 1px;
      height: 1.75rem;
      background: var(--tpi-border, rgba(255, 255, 255, 0.1));
    }

    .cohort-tabs-nav {
      margin-bottom: 1.25rem;
      position: relative;
    }

    .tabs-scroll-wrapper {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }

    .tabs-container {
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }

    /* Edge fade masks for horizontal scroll indication */
    .tabs-scroll-wrapper::before,
    .tabs-scroll-wrapper::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2.75rem;
      pointer-events: none;
      z-index: 1;
      opacity: 0;
      transition: opacity 0.2s ease-in-out;
    }

    .tabs-scroll-wrapper::before {
      left: 0;
      background: linear-gradient(to right, var(--tpi-bg, #fafafa) 20%, transparent);
    }

    .tabs-scroll-wrapper::after {
      right: 0;
      background: linear-gradient(to left, var(--tpi-bg, #fafafa) 20%, transparent);
    }

    .tabs-scroll-wrapper.has-scroll-left::before {
      opacity: 1;
    }

    .tabs-scroll-wrapper.has-scroll-right::after {
      opacity: 1;
    }

    .tabs-scroll-btn {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      z-index: 2;
      background: var(--tpi-surface, #ffffff);
      border: 1px solid var(--tpi-border, rgba(255, 255, 255, 0.1));
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      cursor: pointer;
    }

    .scroll-btn-left {
      left: 0;
    }

    .scroll-btn-right {
      right: 0;
    }

    .scroll-icon {
      flex-shrink: 0;
    }

    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.5rem;
    }

    .toolbar-search {
      flex: 1;
      min-width: 16rem;
      max-width: 24rem;
    }

    .toolbar-filters {
      display: flex;
      align-items: flex-end;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .challenges-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .skeleton-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .skeleton-item {
      min-height: 5rem;
    }

    .pagination {
      display: flex;
      justify-content: center;
      padding-block: var(--space-4, 1.5rem);
    }

    @media (max-width: 768px) {
      .page-head {
        align-items: stretch;
      }

      .metrics-bar {
        justify-content: space-around;
      }

      .toolbar {
        flex-direction: column;
        align-items: stretch;
      }

      .toolbar-search {
        max-width: 100%;
      }

      .toolbar-filters {
        justify-content: flex-start;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentChallengesComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly cohorts = input.required<readonly MyCohortSummary[]>();
  readonly challenges = input.required<readonly StudentChallengeItem[]>();
  readonly isLoading = input<boolean>(false);
  readonly error = input<string | null>(null);

  readonly cohortChange = output<string>();
  readonly openChallenge = output<StudentChallengeItem>();
  readonly retry = output<void>();

  readonly breadcrumbTrail = [{ id: 'challenges', label: 'Desafíos' }];

  readonly tabsContainer = viewChild<ElementRef<HTMLElement>>('tabsContainer');
  readonly canScrollLeft = signal(false);
  readonly canScrollRight = signal(false);

  private resizeObserver?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      this.initTabsScrollObserver();
    });
  }

  readonly activeCohortId = signal<string>('ALL');
  readonly statusFilter = signal<'ALL' | StudentChallengeStatus>('ALL');
  readonly typeFilter = signal<'ALL' | 'PRACTICAL' | 'THEORETICAL'>('ALL');
  readonly searchQuery = signal<string>('');
  readonly sortOption = signal<StudentChallengeSort>('dueDate');
  readonly page = signal<number>(0);
  readonly pageSize = signal<number>(12);

  readonly statusOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todos los estados' },
    { value: 'PENDING', label: 'Pendientes' },
    { value: 'IN_PROGRESS', label: 'En curso' },
    { value: 'SUBMITTED', label: 'Entregados' },
    { value: 'PASSED', label: 'Aprobados' },
    { value: 'FAILED', label: 'No aprobados' },
    { value: 'EXPIRED', label: 'Vencidos' },
  ];

  readonly typeOptions: GenericSelectOption[] = [
    { value: 'ALL', label: 'Todos los tipos' },
    { value: 'PRACTICAL', label: 'Prácticos' },
    { value: 'THEORETICAL', label: 'Teóricos' },
  ];

  readonly cohortTabs = computed<GenericTabItem[]>(() => {
    const list = this.challenges();
    const enrolled = this.cohorts();

    const pendingTotal = list.filter(
      c => c.status === 'PENDING' || c.status === 'IN_PROGRESS',
    ).length;

    const tabs: GenericTabItem[] = [
      {
        id: 'ALL',
        label: 'Todas las materias',
        count: pendingTotal,
      },
    ];

    enrolled.forEach(c => {
      const pendingInCohort = list.filter(
        item =>
          item.cohortId === c.id && (item.status === 'PENDING' || item.status === 'IN_PROGRESS'),
      ).length;

      tabs.push({
        id: c.id,
        label: c.courseBaseName,
        count: pendingInCohort,
      });
    });

    return tabs;
  });

  readonly metrics = computed(() => {
    const list = this.challenges();
    return {
      total: list.length,
      pending: list.filter(c => c.status === 'PENDING').length,
      inProgress: list.filter(c => c.status === 'IN_PROGRESS').length,
      passed: list.filter(c => c.status === 'PASSED').length,
    };
  });

  readonly filteredChallenges = computed(() =>
    filterStudentChallenges(
      this.challenges(),
      this.activeCohortId(),
      this.statusFilter(),
      this.typeFilter(),
      this.searchQuery(),
      this.sortOption(),
    ),
  );

  readonly paginatedChallenges = computed(() => {
    const all = this.filteredChallenges();
    const start = this.page() * this.pageSize();
    return all.slice(start, start + this.pageSize());
  });

  readonly hasActiveFilters = computed(
    () =>
      this.statusFilter() !== 'ALL' ||
      this.typeFilter() !== 'ALL' ||
      this.searchQuery().trim().length > 0 ||
      this.activeCohortId() !== 'ALL',
  );

  private getScrollElement(): HTMLElement | null {
    const container = this.tabsContainer()?.nativeElement;
    if (!container) return null;
    return container.querySelector<HTMLElement>('.tpi-tabs') ?? container;
  }

  private initTabsScrollObserver(): void {
    const el = this.getScrollElement();
    if (!el) return;

    this.checkScroll();

    el.addEventListener('scroll', this.onScrollHandler, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.checkScroll();
      });
      this.resizeObserver.observe(el);
      const container = this.tabsContainer()?.nativeElement;
      if (container) {
        this.resizeObserver.observe(container);
      }
    }

    this.destroyRef.onDestroy(() => {
      el.removeEventListener('scroll', this.onScrollHandler);
      this.resizeObserver?.disconnect();
    });
  }

  private readonly onScrollHandler = (): void => {
    this.checkScroll();
  };

  checkScroll(): void {
    const el = this.getScrollElement();
    if (!el) {
      this.canScrollLeft.set(false);
      this.canScrollRight.set(false);
      return;
    }
    const tolerance = 4;
    const hasOverflow = el.scrollWidth > el.clientWidth + tolerance;
    this.canScrollLeft.set(hasOverflow && el.scrollLeft > tolerance);
    this.canScrollRight.set(
      hasOverflow && el.scrollLeft + el.clientWidth < el.scrollWidth - tolerance,
    );
  }

  scrollTabs(direction: 'left' | 'right'): void {
    const el = this.getScrollElement();
    if (!el) return;
    const delta = direction === 'left' ? -220 : 220;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: 'smooth' });
    }
    setTimeout(() => this.checkScroll(), 250);
  }

  onCohortTabChange(cohortId: string): void {
    this.activeCohortId.set(cohortId);
    this.page.set(0);
    this.cohortChange.emit(cohortId);

    setTimeout(() => {
      const el = this.getScrollElement();
      const activeTab = el?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (typeof activeTab?.scrollIntoView === 'function') {
        activeTab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      this.checkScroll();
    }, 50);
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.page.set(0);
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value as 'ALL' | StudentChallengeStatus);
    this.page.set(0);
  }

  onTypeChange(value: string): void {
    this.typeFilter.set(value as 'ALL' | 'PRACTICAL' | 'THEORETICAL');
    this.page.set(0);
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
  }

  resetFilters(): void {
    this.activeCohortId.set('ALL');
    this.statusFilter.set('ALL');
    this.typeFilter.set('ALL');
    this.searchQuery.set('');
    this.page.set(0);
  }

  goHome(): void {
    void this.router.navigate(['/dashboard']);
  }
}
