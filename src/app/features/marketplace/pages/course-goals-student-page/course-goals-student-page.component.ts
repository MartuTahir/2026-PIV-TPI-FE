import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTooltip,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { GoalSummary } from '../../data-access/course-goals-student.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  StudentGoalTab,
  formatGoalDate,
  studentGoalTab,
} from '../../data-access/goal-student-display';
import { marketErrorMessage } from '../../data-access/market-api-error';
import { GoalStudentCardComponent } from '../../ui/goal-student-card/goal-student-card.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';

const PAGE_SIZE = 12;
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.studentGoals';
const TABS: StudentGoalTab[] = ['inProgress', 'finished'];

/**
 * Collective goals of a course for an enrolled student (US-9481, Taiga #9567): open goals
 * (including the ones settling or forfeiting) and finished ones, as cards or as a table.
 */
@Component({
  selector: 'app-course-goals-student-page',
  imports: [
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTabs,
    GenericTable,
    GenericTableCell,
    GenericTooltip,
    GenericViewToggle,
    GoalStudentCardComponent,
    MarketHeaderComponent,
    TPipe,
  ],
  template: `
    <app-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
    />

    <section class="goals-page">
      <div class="head-block">
        <generic-back-link
          [link]="['/marketplace/course', courseId()]"
          [label]="'marketplace.goals.student.backToHub' | t"
        />

        <header class="page-head">
          <div class="head-text">
            <h2 class="page-title">{{ 'marketplace.goals.student.title' | t }}</h2>
            <p class="subtitle">{{ 'marketplace.goals.student.subtitle' | t }}</p>
          </div>
        </header>
      </div>

      <div class="toolbar-row">
        <generic-tabs
          [tabs]="tabs()"
          [activeId]="selectedTab()"
          (activeIdChange)="onTabChange($event)"
        />
        <generic-view-toggle
          [mode]="viewMode()"
          [groupLabel]="'marketplace.goals.manage.viewToggle.group' | t"
          [cardsLabel]="'marketplace.goals.manage.viewToggle.cards' | t"
          [listLabel]="'marketplace.goals.manage.viewToggle.list' | t"
          [cardsTitle]="'marketplace.goals.manage.viewToggle.cardsTitle' | t"
          [listTitle]="'marketplace.goals.manage.viewToggle.listTitle' | t"
          (modeChange)="onViewModeChange($event)"
        />
      </div>

      <!-- Focus target after a page change: it stays mounted while the tab changes. -->
      <div #results class="results" tabindex="-1">
        @if (loadingFirstTime()) {
          <div aria-busy="true">
            <div class="loading-grid" aria-hidden="true">
              @for (item of loadingPlaceholders; track item) {
                <generic-skeleton variant="card" />
              }
            </div>
          </div>
          <p class="tpi-sr-only" role="status">{{ 'marketplace.goals.student.loading' | t }}</p>
        } @else if (errorMessage(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.goals.student.loadFailedTitle' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="goalsResource.reload()">
              {{ 'marketplace.goals.student.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (tabGoals().length === 0) {
          <generic-empty-state
            [title]="'marketplace.goals.student.empty.' + selectedTab() + 'Title' | t"
            [description]="'marketplace.goals.student.empty.' + selectedTab() + 'Description' | t"
          />
        } @else {
          @if (viewMode() === 'cards') {
            <ul class="goals-grid" [attr.aria-label]="'marketplace.goals.student.title' | t">
              @for (goal of pagedGoals(); track goal.goalId) {
                <li class="goal-item">
                  <app-goal-student-card [courseId]="courseId()" [goal]="goal" />
                </li>
              }
            </ul>
          } @else {
            <generic-table
              [caption]="'marketplace.goals.student.title' | t"
              [columns]="tableColumns()"
              [rows]="tableRows()"
              [pageSize]="pageSize"
              [searchable]="false"
              [actions]="tableActions()"
              actionsMode="buttons"
              [actionsHeader]="'marketplace.goals.student.table.actions' | t"
              (actionClick)="goToDetail(rowGoalId($event.row))"
            >
              <ng-template genericTableCell="title" let-row>
                <generic-tooltip class="title-tip" [text]="rowTitle(row)" position="top">
                  <span class="table-title">{{ rowTitle(row) }}</span>
                </generic-tooltip>
              </ng-template>
            </generic-table>
          }

          @if (tabGoals().length > pageSize) {
            <div class="pagination-wrapper">
              <generic-pagination
                [noun]="'marketplace.goals.manage.pager.noun' | t"
                [showingLabel]="'marketplace.goals.manage.pager.showing' | t"
                [ofLabel]="'marketplace.goals.manage.pager.of' | t"
                [navLabel]="'marketplace.goals.manage.pager.nav' | t"
                [previousLabel]="'marketplace.goals.manage.pager.previous' | t"
                [nextLabel]="'marketplace.goals.manage.pager.next' | t"
                [pageLabel]="'marketplace.goals.manage.pager.page' | t"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="tabGoals().length"
                [pageSize]="pageSize"
                [page]="page()"
                (pageChange)="onPageChange($event)"
              />
            </div>
          }
          <p class="tpi-sr-only" aria-live="polite" role="status">{{ pageAnnouncement() }}</p>
        }
      </div>
    </section>
  `,
  styleUrl: './course-goals-student-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseGoalsStudentPageComponent {
  private readonly goalsService = inject(CourseGoalsStudentService);
  private readonly context = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;

  readonly selectedTab = signal<StudentGoalTab>('inProgress');
  /** A reused page instance for another course starts again from its first page. */
  readonly page = linkedSignal<string, number>({
    source: () => this.courseId(),
    computation: () => 0,
  });
  readonly pageSize = PAGE_SIZE;
  /** Tabs are split on the client from one fetch: the pager offers no size choice. */
  readonly noPageSizeChoices: number[] = [];

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  readonly loadingPlaceholders = Array.from({ length: 6 }, (_, i) => i);
  readonly viewMode = signal<ViewMode>(this.readInitialView());

  readonly goalsResource = this.goalsService.list(() => this.courseId());

  readonly loadingFirstTime = computed(
    () => this.goalsResource.isLoading() && !this.goalsResource.hasValue(),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalsResource.error();
    if (!err) return undefined;
    this.i18n.lang();
    return marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.student.loadFailed'));
  });

  readonly tabGoals = computed<GoalSummary[]>(() => {
    if (this.goalsResource.error()) return [];
    const tab = this.selectedTab();
    return (this.goalsResource.value()?.content ?? []).filter(
      g => studentGoalTab(g.status) === tab,
    );
  });

  readonly pagedGoals = computed<GoalSummary[]>(() => {
    const start = this.page() * this.pageSize;
    return this.tabGoals().slice(start, start + this.pageSize);
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return TABS.map(tab => ({
      id: tab,
      label: this.i18n.t(`marketplace.goals.student.tabs.${tab}`),
    }));
  });

  readonly tableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return (['title', 'status', 'progress', 'contributors', 'closesAt'] as const).map(key => ({
      key,
      header: this.i18n.t(`marketplace.goals.student.table.${key}`),
      // A long title must not squeeze the other columns out of the table.
      ...(key === 'title' ? { width: '35%' } : {}),
    }));
  });

  /** The single row action: open the goal. */
  readonly tableActions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'view', label: this.i18n.t('marketplace.goals.student.card.viewDetail') }];
  });

  /** Same data as the cards, so switching views never hides anything. */
  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.pagedGoals().map(g => ({
      id: String(g.goalId),
      goalId: g.goalId,
      title: g.title,
      status: this.i18n.t(`marketplace.goals.student.status.${g.status}`),
      progress: this.i18n.t('marketplace.goals.student.progressValue', {
        confirmed: g.confirmedAmount,
        target: g.targetAmount,
        percent: g.progressPercent,
      }),
      contributors: String(g.contributorsCount),
      closesAt: formatGoalDate(g.closesAt, this.i18n.locale()),
    }));
  });

  /** Announces the shown range, e.g. "Mostrando 13–24 de 30 metas". */
  readonly pageAnnouncement = computed(() => {
    this.i18n.lang();
    const total = this.tabGoals().length;
    const shown = this.pagedGoals().length;
    if (total === 0 || shown === 0) return '';
    const from = this.page() * this.pageSize + 1;
    return this.i18n.t('marketplace.goals.manage.pager.range', {
      from,
      to: from + shown - 1,
      total,
    });
  });

  constructor() {
    // A reload can shrink the tab (e.g. a goal got funded and moved to "Terminadas"):
    // go back to the last page that still exists.
    effect(() => {
      const lastPage = Math.max(0, Math.ceil(this.tabGoals().length / this.pageSize) - 1);
      if (untracked(() => this.page()) > lastPage) this.page.set(lastPage);
    });
  }

  onTabChange(tab: string): void {
    if (tab !== 'inProgress' && tab !== 'finished') return;
    this.selectedTab.set(tab);
    this.page.set(0);
  }

  onPageChange(page: number): void {
    this.page.set(page);
    // Keyboard users land on the new results instead of staying on the pager.
    this.results()?.nativeElement.focus();
  }

  onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Storage may be unavailable (private mode, sandbox): the choice just is not remembered.
    }
  }

  rowGoalId(row: GenericTableRow): number {
    return Number(row['goalId']);
  }

  rowTitle(row: GenericTableRow): string {
    return String(row['title']);
  }

  goToDetail(goalId: number): void {
    void this.router.navigate(['/marketplace/course', this.courseId(), 'goals', goalId]);
  }

  private readInitialView(): ViewMode {
    try {
      const stored = localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === 'cards' || stored === 'list') return stored;
    } catch {
      // Storage may be unavailable: fall back to cards.
    }
    return 'cards';
  }
}
