import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { injectStudentMarketLink } from '../../data-access/student-market-link';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Signal,
  WritableSignal,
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
  GenericButton,
  GenericItemIcon,
  GenericCallout,
  GenericCheckbox,
  GenericDropdown,
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSearchField,
  GenericSkeleton,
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
import { RegionalFormatService } from '../../../../core/format';
import { SEARCH_DEBOUNCE_MS, debouncedTerm } from '../../data-access/catalog-paging';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import {
  GoalBenefitType,
  GoalContributionMode,
} from '../../data-access/course-goals-manage.models';
import { GoalStatus, GoalSummary } from '../../data-access/course-goals-student.models';
import {
  CourseGoalsStudentService,
  StudentGoalsPageQuery,
} from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { StudentGoalTab, formatGoalDate } from '../../data-access/goal-student-display';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { marketErrorMessage } from '../../data-access/market-api-error';
import { FitToWindowDirective } from '../../ui/fit-to-window/fit-to-window.directive';
import { GoalStudentCardComponent } from '../../ui/goal-student-card/goal-student-card.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const PAGE_SIZE = 3;
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.studentGoals';
const FILTERS = 'marketplace.goals.student.filters';
/** Value of the benefit filter that keeps every goal. */
const ALL_BENEFITS = 'ALL';
const BENEFIT_VALUES: readonly (GoalBenefitType | typeof ALL_BENEFITS)[] = [
  ALL_BENEFITS,
  'ITEM',
  'EXTERNAL',
];
/** Value of the status filter that keeps open and finished goals together. */
const ALL_STATUSES = 'all';
const STATUS_VALUES: readonly (StudentGoalTab | typeof ALL_STATUSES)[] = [
  'inProgress',
  'finished',
  ALL_STATUSES,
];
const MODE_VALUES: readonly GoalContributionMode[] = ['FREE', 'FIXED'];
const SORT_VALUES = ['closesAt', 'progress', 'name'] as const;
type GoalSort = (typeof SORT_VALUES)[number];

/** UI state scoped to one course, as in the shop: it goes back to `initial` on another course. */
function perCourseState<T>(courseId: Signal<string>, initial: T): WritableSignal<T> {
  return linkedSignal({ source: courseId, computation: () => initial });
}

/**
 * Collective goals of a course for an enrolled student (US-9481, Taiga #9567): open goals
 * (including the ones settling or forfeiting) and finished ones, as cards or as a table. Like the
 * shop, a shared toolbar searches, opens filters (status, benefit, contribution mode),
 * sorts and switches the view.
 */
@Component({
  selector: 'app-course-goals-student-page',
  host: { 'data-market-viewport': '' },
  imports: [
    AnnouncePaginationDirective,
    ManageMarketFrameComponent,
    GenericButton,
    GenericItemIcon,
    GenericCallout,

    GenericCheckbox,
    GenericDropdown,
    GenericEmptyState,
    GenericPagination,
    GenericRadioGroup,
    GenericSearchField,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTooltip,
    GenericViewToggle,
    GoalStudentCardComponent,
    FitToWindowDirective,
    MarketHeaderComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <app-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
    />

    <section class="goals-page" [appFitToWindow]="fitContent()" fitFill>
      <div class="head-block">
        <header class="page-head">
          <div class="head-text">
            <div class="title-with-hint">
              <h2 class="page-title">{{ 'marketplace.goals.student.title' | t }}</h2>
              <app-help-hint [topic]="helpTopics.communityGoals" />
            </div>
          </div>
        </header>
      </div>

      <app-manage-market-frame
        [filtersLabel]="'marketplace.goals.student.filters.label' | t"
        [resultsLabel]="'marketplace.goals.student.title' | t"
        [activeFilters]="
          (statusFilter() !== 'inProgress' ? 1 : 0) +
          (benefitFilter() !== allBenefits ? 1 : 0) +
          (modeFilter().length > 0 ? 1 : 0)
        "
        (filtersCleared)="clearFilters()"
      >
        <generic-search-field
          search
          [label]="'marketplace.goals.student.filters.searchLabel' | t"
          [placeholder]="'marketplace.goals.student.filters.searchPlaceholder' | t"
          [clearLabel]="'marketplace.goals.student.filters.clearSearch' | t"
          [(value)]="searchQuery"
        />
        <ng-container filters>
          <generic-radio-group
            name="goal-status"
            [label]="'marketplace.goals.student.filters.statusLabel' | t"
            [options]="statusOptions()"
            [value]="statusFilter()"
            (valueChange)="setStatus($event)"
          />
          <generic-radio-group
            name="goal-benefit"
            [label]="'marketplace.goals.student.filters.benefitLabel' | t"
            [options]="benefitOptions()"
            [value]="benefitFilter()"
            (valueChange)="benefitFilter.set($event ?? allBenefits)"
          />
          <fieldset class="checks">
            <legend>{{ 'marketplace.goals.student.filters.modeLabel' | t }}</legend>
            @for (mode of modeValues; track mode) {
              <generic-checkbox
                [label]="'marketplace.goals.student.mode.' + mode | t"
                [checked]="modeFilter().includes(mode)"
                (checkedChange)="toggleMode(mode, $event)"
              />
            }
          </fieldset>
        </ng-container>
        <ng-container toolbar>
          <p class="count" role="status">
            @if (!loadingFirstTime() && !errorMessage()) {
              {{ resultsLabel() }}
            }
          </p>
          <generic-dropdown
            [label]="sortTrigger()"
            [items]="sortOptions()"
            align="right"
            (itemSelect)="setSort($event.id)"
          />
          <generic-view-toggle
            class="view-switch"
            size="control"
            [mode]="viewMode()"
            [groupLabel]="'marketplace.goals.manage.viewToggle.group' | t"
            [cardsLabel]="'marketplace.goals.manage.viewToggle.cards' | t"
            [listLabel]="'marketplace.goals.manage.viewToggle.list' | t"
            [cardsTitle]="'marketplace.goals.manage.viewToggle.cardsTitle' | t"
            [listTitle]="'marketplace.goals.manage.viewToggle.listTitle' | t"
            (modeChange)="onViewModeChange($event)"
          />
        </ng-container>
        <!-- Focus target after a page change: it stays mounted while the tab changes. -->
        <div #results class="results" tabindex="-1" [attr.aria-busy]="goalsResource.isLoading()">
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
            <generic-callout
              tone="danger"
              [title]="'marketplace.goals.student.loadFailedTitle' | t"
            >
              <p>{{ message }}</p>
              <generic-button variant="ghost" size="sm" (click)="goalsResource.reload()">
                {{ 'marketplace.goals.student.retry' | t }}
              </generic-button>
            </generic-callout>
          } @else if (statusTotal() === 0) {
            <generic-empty-state
              [title]="'marketplace.goals.student.empty.' + statusFilter() + 'Title' | t"
              [description]="
                'marketplace.goals.student.empty.' + statusFilter() + 'Description' | t
              "
            />
          } @else if (shownGoals().length === 0) {
            <generic-empty-state
              [title]="'marketplace.goals.student.filters.noResultsTitle' | t"
              [description]="'marketplace.goals.student.filters.noResultsDescription' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                {{ 'marketplace.goals.student.filters.clear' | t }}
              </generic-button>
            </generic-empty-state>
          } @else {
            @if (viewMode() === 'cards') {
              <ul class="goals-grid" [attr.aria-label]="'marketplace.goals.student.title' | t">
                @for (goal of pagedGoals(); track goal.goalId) {
                  <li class="goal-item">
                    <app-goal-student-card
                      [courseId]="courseId()"
                      [goal]="goal"
                      [offers]="rewardOffers()"
                    />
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
                <ng-template genericTableCell="progress" let-row>
                  <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                  {{ row['progress'] }}
                </ng-template>
              </generic-table>
            }

            @if (totalGoals() > pageSize) {
              <div class="pagination-wrapper">
                <generic-pagination
                  appAnnouncePagination
                  [noun]="'marketplace.goals.manage.pager.noun' | t"
                  [showingLabel]="'marketplace.goals.manage.pager.showing' | t"
                  [ofLabel]="'marketplace.goals.manage.pager.of' | t"
                  [navLabel]="'marketplace.goals.manage.pager.nav' | t"
                  [previousLabel]="'marketplace.goals.manage.pager.previous' | t"
                  [nextLabel]="'marketplace.goals.manage.pager.next' | t"
                  [pageLabel]="'marketplace.goals.manage.pager.page' | t"
                  [pageSizeOptions]="noPageSizeChoices"
                  [total]="totalGoals()"
                  [pageSize]="pageSize"
                  [page]="page()"
                  (pageChange)="onPageChange($event)"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                />
              </div>
            } @else {
              <!-- Keeps the pager's room, as the shop does: the page keeps its height on one page. -->
              <div class="pager-slot" aria-hidden="true"></div>
            }
            <p class="tpi-sr-only" aria-live="polite" role="status">{{ pageAnnouncement() }}</p>
          }
        </div>
      </app-manage-market-frame>
    </section>
  `,
  styleUrl: './course-goals-student-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseGoalsStudentPageComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  readonly marketLink = injectStudentMarketLink();
  private readonly goalsService = inject(CourseGoalsStudentService);
  private readonly context = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  readonly courseId = input.required<string>();
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;

  /** Which goals the list shows: open (settling/forfeiting too), finished, or all of them. */
  readonly statusFilter = perCourseState<StudentGoalTab | typeof ALL_STATUSES>(
    this.courseId,
    'inProgress',
  );

  readonly allBenefits = ALL_BENEFITS;
  readonly modeValues = MODE_VALUES;
  /** `ALL` or a benefit type; a plain string because the radio group binds one. */
  readonly benefitFilter = perCourseState<string>(this.courseId, ALL_BENEFITS);
  /** Contribution modes to keep; none checked keeps every goal. */
  readonly modeFilter = perCourseState<readonly GoalContributionMode[]>(this.courseId, []);
  readonly searchQuery = perCourseState(this.courseId, '');
  /**
   * The search term the server is asked for: the typed one, once the person stops typing. It
   * starts empty, as the search does: the course input is not set yet while the page is built.
   */
  private readonly appliedSearch = debouncedTerm(() => this.searchQuery(), SEARCH_DEBOUNCE_MS, '');
  readonly sort = perCourseState<GoalSort>(this.courseId, 'closesAt');

  /** The first page again whenever the course, the status, a filter, the search or the order change. */
  readonly page = linkedSignal<string, number>({
    source: () =>
      [
        this.courseId(),
        this.statusFilter(),
        this.benefitFilter(),
        this.modeFilter().join(','),
        this.appliedSearch(),
        this.sort(),
      ].join('|'),
    computation: () => 0,
  });
  readonly pageSize = PAGE_SIZE;
  /** The existing three-card page size is fixed for both views. */
  readonly noPageSizeChoices: number[] = [];

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  /** One skeleton per goal of a page, so the page keeps its height when the goals arrive. */
  readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, i) => i);
  readonly viewMode = signal<ViewMode>(this.readInitialView());

  readonly selectedStatuses = computed<readonly GoalStatus[]>(() => {
    switch (this.statusFilter()) {
      case 'inProgress':
        return ['OPEN', 'SETTLING', 'FORFEITING'];
      case 'finished':
        return ['FUNDED', 'FAILED', 'CANCELLED'];
      default:
        return ['OPEN', 'SETTLING', 'FORFEITING', 'FUNDED', 'FAILED', 'CANCELLED'];
    }
  });
  readonly query = computed<StudentGoalsPageQuery>(() => ({
    page: this.page(),
    size: this.pageSize,
    statuses: this.selectedStatuses(),
    benefitType:
      this.benefitFilter() === ALL_BENEFITS ? undefined : (this.benefitFilter() as GoalBenefitType),
    contributionModes: this.modeFilter(),
    search: this.appliedSearch(),
    sort:
      this.sort() === 'closesAt' ? 'CLOSES_AT' : this.sort() === 'progress' ? 'PROGRESS' : 'NAME',
  }));
  readonly goalsResource = this.goalsService.list(() => this.courseId(), this.query);
  /** Counts cover the whole selected status, independently of search and other filters. */
  readonly benefitCounts = BENEFIT_VALUES.map(benefitType =>
    this.goalsService.list(
      () => this.courseId(),
      () => ({
        page: 0,
        size: 1,
        statuses: this.selectedStatuses(),
        benefitType: benefitType === ALL_BENEFITS ? undefined : benefitType,
      }),
    ),
  );
  readonly statusTotal = computed(() => {
    const resource = this.benefitCounts[0];
    return resource.error() ? undefined : resource.value()?.page.totalElements;
  });
  readonly totalGoals = computed(() =>
    this.goalsResource.error() ? 0 : (this.goalsResource.value()?.page.totalElements ?? 0),
  );

  readonly loadingFirstTime = computed(
    () => this.goalsResource.isLoading() && !this.goalsResource.hasValue(),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalsResource.error();
    if (!err) return undefined;
    this.i18n.lang();
    return marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.student.loadFailed'));
  });

  /**
   * What changes the height of the page, for its fit to the screen: the status, the page, the
   * view, the goals on it, loading or failing, the language.
   */
  readonly fitContent = computed(() =>
    [
      this.statusFilter(),
      this.page(),
      this.viewMode(),
      this.pagedGoals().length,
      this.shownGoals().length,
      this.goalsResource.isLoading(),
      !!this.goalsResource.error(),
      this.i18n.lang(),
    ]
      .map(String)
      .join('|'),
  );

  /** Filtering, sorting and slicing happen on the server, before its totals are computed. */
  readonly shownGoals = computed<GoalSummary[]>(() =>
    this.goalsResource.error() ? [] : (this.goalsResource.value()?.content ?? []),
  );
  readonly pagedGoals = this.shownGoals;
  private readonly rewardCatalog = inject(MarketplaceService).allOffers(
    computed(() =>
      this.viewMode() === 'cards' && this.pagedGoals().some(goal => goal.benefitType === 'ITEM')
        ? this.courseId()
        : undefined,
    ),
  );
  readonly rewardOffers = computed(() =>
    this.rewardCatalog.error() ? [] : (this.rewardCatalog.value() ?? []),
  );

  /** Each benefit with how many goals of the status have it, whatever the other filters say. */
  readonly benefitOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return BENEFIT_VALUES.map((value, index) => {
      const resource = this.benefitCounts[index];
      const count = resource.error() ? undefined : resource.value()?.page.totalElements;
      const label =
        value === ALL_BENEFITS
          ? this.i18n.t(`${FILTERS}.all`)
          : this.i18n.t(`marketplace.goals.student.benefitType.${value}`);
      return { value, label: count === undefined ? label : `${label} (${count})` };
    });
  });

  readonly sortOptions = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    return SORT_VALUES.map(id => ({ id, label: this.i18n.t(`${FILTERS}.sort.${id}`) }));
  });
  /** The trigger names the order in use, so the menu needs no label above it. */
  readonly sortTrigger = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`${FILTERS}.sortTrigger`, {
      sort: this.i18n.t(`${FILTERS}.sort.${this.sort()}`),
    });
  });

  /** "4 metas", or "1 meta": the translations have no plural forms. */
  readonly resultsLabel = computed(() => {
    this.i18n.lang();
    const n = this.totalGoals();
    return this.i18n.t(`${FILTERS}.${n === 1 ? 'resultsOne' : 'results'}`, { n });
  });

  /** Any filter or search is on: "Limpiar filtros" has something to clear. */
  readonly hasFilters = computed(
    () =>
      this.statusFilter() !== 'inProgress' ||
      this.searchQuery() !== '' ||
      this.benefitFilter() !== ALL_BENEFITS ||
      this.modeFilter().length > 0,
  );

  readonly statusOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return STATUS_VALUES.map(value => ({
      value,
      label: this.i18n.t(`${FILTERS}.status.${value}`),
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
        confirmed: formatCoinAmount(this.i18n, g.confirmedAmount),
        target: formatCoinAmount(this.i18n, g.targetAmount),
        percent: g.progressPercent,
      }),
      contributors: String(g.contributorsCount),
      closesAt: formatGoalDate(g.closesAt, this.format),
    }));
  });

  /** Announces the shown range, e.g. "Mostrando 13–24 de 30 metas". */
  readonly pageAnnouncement = computed(() => {
    this.i18n.lang();
    const total = this.totalGoals();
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
    // A reload can shrink the list (e.g. a goal got funded and moved to "Terminadas"):
    // go back to the last page that still exists.
    effect(() => {
      if (
        this.goalsResource.isLoading() ||
        this.goalsResource.error() ||
        !this.goalsResource.hasValue()
      )
        return;
      const metadata = this.goalsResource.value()?.page;
      if (metadata?.number !== untracked(() => this.page())) return;
      const lastPage = Math.max(0, metadata.totalPages - 1);
      if (untracked(() => this.page()) > lastPage) this.page.set(lastPage);
    });
  }

  setStatus(value: string | undefined): void {
    if (value !== 'inProgress' && value !== 'finished' && value !== ALL_STATUSES) return;
    this.statusFilter.set(value);
  }

  toggleMode(mode: GoalContributionMode, checked: boolean): void {
    this.modeFilter.update(modes =>
      checked ? [...modes.filter(m => m !== mode), mode] : modes.filter(m => m !== mode),
    );
  }

  setSort(id: string): void {
    if ((SORT_VALUES as readonly string[]).includes(id)) this.sort.set(id as GoalSort);
  }

  clearFilters(): void {
    this.statusFilter.set('inProgress');
    this.benefitFilter.set(ALL_BENEFITS);
    this.modeFilter.set([]);
    this.searchQuery.set('');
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
    void this.router.navigate(this.marketLink(this.courseId(), 'goals', goalId));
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
