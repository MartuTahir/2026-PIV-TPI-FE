import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  type GenericFilterChipOption,
  GenericSearchField,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { overlayTrigger } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { searchable } from '../../data-access/catalog-search';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { GoalStatus, GoalSummary } from '../../data-access/course-goals-manage.models';
import { CourseGoalsManageService } from '../../data-access/course-goals-manage.service';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { GoalCardComponent } from '../../ui/goal-card/goal-card.component';
import { GoalRowComponent } from '../../ui/goal-row/goal-row.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { ManageMarketFilterComponent } from '../../ui/manage-market-filter/manage-market-filter.component';
import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { ManageMarketNavComponent } from '../manage-market-nav/manage-market-nav.component';

import { injectManageMarketLink } from '../../data-access/manage-market-link';

/** Benefit filter values: `ALL` or a goal benefit type. */
const BENEFIT_VALUES = ['ALL', 'ITEM', 'EXTERNAL'] as const;

/** Goals per page: two rows of the two-column card grid, or eight compact rows. */
const CARDS_PAGE_SIZE = 4;
const LIST_PAGE_SIZE = 8;
/** Largest page `GET /goals` serves (the backend caps `size` at 100). */
const CLIENT_FILTER_SIZE = 100;
const CLOCK_TICK_MS = 30_000;
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.goals';
const STATUS_TABS: (GoalStatus | 'ALL')[] = [
  'ALL',
  'OPEN',
  'DRAFT',
  'FUNDED',
  'SETTLING',
  'FORFEITING',
  'FAILED',
  'CANCELLED',
];

/**
 * Metas colaborativas section of the professor market (US-9480, Taiga #9545): the market header,
 * status and benefit filters in the side column, and a toolbar with search, count, view and
 * "Nueva meta" over the goals as cards or rows. Status and paging run on the server. `GET /goals`
 * takes no benefit or title filter yet (TODO(backend): `benefit_type` and `q` query params on
 * GET /api/market/courses/{courseId}/goals), so while one is active the list loads its biggest page,
 * filters all of it and pages it here: the count and the pager follow the filtered result.
 */
@Component({
  selector: 'app-course-goals-manage-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericViewToggle,
    RouterLink,
    CourseClosedNoticeComponent,
    GoalCardComponent,
    GoalRowComponent,
    ManageForbiddenStateComponent,
    ManageMarketFilterComponent,
    ManageMarketFrameComponent,
    ManageMarketNavComponent,
    TPipe,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="page">
        <app-manage-market-nav [courseId]="courseId()" section="goals" />

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        }

        <app-manage-market-frame
          [filtersLabel]="'marketplace.professor.nav.filters' | t"
          [resultsLabel]="'marketplace.professor.nav.results' | t"
          [activeFilters]="activeFiltersCount()"
          (filtersCleared)="clearPanelFilters()"
        >
          <generic-search-field
            search
            [label]="'marketplace.professor.goals.searchLabel' | t"
            [clearLabel]="'marketplace.manage.clearSearch' | t"
            [placeholder]="'marketplace.professor.goals.searchPlaceholder' | t"
            [(value)]="searchQuery"
          />

          <ng-container filters>
            <!-- TODO(backend): GET /goals has no per-status counts, so the options carry none. -->
            <app-manage-market-filter
              [label]="'marketplace.professor.goals.statusLabel' | t"
              [options]="statusOptions()"
              [value]="selectedStatus()"
              (valueChange)="onStatusChange($event)"
            />
            <app-manage-market-filter
              [label]="'marketplace.professor.goals.benefitLabel' | t"
              [options]="benefitOptions()"
              [value]="benefitFilter()"
              (valueChange)="benefitFilter.set($event)"
            />
          </ng-container>

          <ng-container toolbar>
            <p class="count" role="status">{{ countLabel() }}</p>
            <generic-view-toggle
              class="view-toggle"
              size="control"
              [mode]="viewMode()"
              [groupLabel]="'marketplace.goals.manage.viewToggle.group' | t"
              [cardsLabel]="'marketplace.goals.manage.viewToggle.cards' | t"
              [listLabel]="'marketplace.goals.manage.viewToggle.list' | t"
              [cardsTitle]="'marketplace.goals.manage.viewToggle.cardsTitle' | t"
              [listTitle]="'marketplace.goals.manage.viewToggle.listTitle' | t"
              (modeChange)="onViewModeChange($event)"
            />
            @if (!readOnly()) {
              <a genericButton variant="primary" [routerLink]="createLink()">
                <generic-icon name="plus" [size]="18" />
                {{ 'marketplace.goals.manage.create' | t }}
              </a>
            }
          </ng-container>

          <!-- Focus target after a page change: it stays mounted while the next page loads. -->
          <div #results class="goals-results" tabindex="-1">
            @if (loadingFirstTime()) {
              <div aria-busy="true">
                <div
                  aria-hidden="true"
                  [class.goals-grid]="viewMode() === 'cards'"
                  [class.goals-list]="viewMode() === 'list'"
                >
                  @for (item of loadingPlaceholders(); track item) {
                    @if (viewMode() === 'list') {
                      <generic-skeleton variant="text" [lines]="2" />
                    } @else {
                      <generic-skeleton variant="card" />
                    }
                  }
                </div>
              </div>
              <p class="tpi-sr-only" role="status">{{ 'marketplace.goals.manage.loading' | t }}</p>
            } @else if (errorMessage(); as message) {
              <app-error-state
                [title]="'marketplace.manage.loadFailedTitle' | t"
                [description]="message"
                [retryLabel]="'marketplace.manage.retry' | t"
                (retry)="goalsResource.reload()"
              />
            } @else if (displayedGoals().length === 0) {
              @if (hasFilters()) {
                <generic-empty-state
                  [title]="filteredEmptyTitle() | t"
                  [description]="'marketplace.goals.manage.filteredEmptyDescription' | t"
                >
                  <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                    {{ 'common.actions.clearFilters' | t }}
                  </generic-button>
                </generic-empty-state>
              } @else {
                <generic-empty-state
                  [title]="'marketplace.goals.manage.emptyTitle' | t"
                  [description]="'marketplace.goals.manage.emptyDescription' | t"
                >
                  @if (!readOnly()) {
                    <a action genericButton variant="primary" size="sm" [routerLink]="createLink()">
                      {{ 'marketplace.goals.manage.createFirst' | t }}
                    </a>
                  }
                </generic-empty-state>
              }
            } @else {
              @if (viewMode() === 'cards') {
                <ul class="goals-grid" [attr.aria-label]="'marketplace.professor.nav.goals' | t">
                  @for (goal of displayedGoals(); track goal.goalId) {
                    <li class="goal-item">
                      <app-goal-card
                        [courseId]="courseId()"
                        [goal]="goal"
                        [readOnly]="readOnly()"
                        [now]="now()"
                        [busy]="actionInFlight() !== null"
                        (publish)="openPublishModal($event)"
                        (cancelGoal)="openCancelModal($event)"
                        (discard)="openDiscardModal($event)"
                      />
                    </li>
                  }
                </ul>
              } @else {
                <ul class="goals-list" [attr.aria-label]="'marketplace.professor.nav.goals' | t">
                  @for (goal of displayedGoals(); track goal.goalId) {
                    <li>
                      <app-goal-row
                        [courseId]="courseId()"
                        [goal]="goal"
                        [readOnly]="readOnly()"
                        [now]="now()"
                        [busy]="actionInFlight() !== null"
                        (publish)="openPublishModal($event)"
                        (cancelGoal)="openCancelModal($event)"
                        (discard)="openDiscardModal($event)"
                      />
                    </li>
                  }
                </ul>
              }
            }

            @if (!loadingFirstTime() && !errorMessage() && listTotal() > pageSize()) {
              <div class="pager">
                <generic-pagination
                  appAnnouncePagination
                  [noun]="'marketplace.goals.manage.pager.noun' | t"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                  [pageSizeOptions]="noPageSizeChoices"
                  [total]="listTotal()"
                  [pageSize]="pageSize()"
                  [page]="shownPage()"
                  (pageChange)="onPageChange($event)"
                />
              </div>
            }
          </div>
        </app-manage-market-frame>
      </section>

      <generic-confirm-modal
        [(open)]="publishModalOpen"
        [title]="'marketplace.goals.manage.modals.publishTitle' | t"
        [message]="'marketplace.goals.manage.modals.publishBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.publishConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.publishKeep' | t"
        (confirmed)="confirmPublish()"
        (cancelled)="dismissDialog()"
      />

      <!-- Cancel Confirmation Modal (D11) -->
      <generic-confirm-modal
        destructive
        [(open)]="cancelModalOpen"
        [title]="'marketplace.goals.manage.modals.cancelTitle' | t"
        [message]="'marketplace.goals.manage.modals.cancelBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.cancelConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.keepGoal' | t"
        (confirmed)="confirmCancel()"
        (cancelled)="dismissDialog()"
      />

      <!-- Discard Draft Modal -->
      <generic-confirm-modal
        destructive
        [(open)]="discardModalOpen"
        [title]="'marketplace.goals.manage.modals.discardTitle' | t"
        [message]="'marketplace.goals.manage.modals.discardBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.discardConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.keepDraft' | t"
        (confirmed)="confirmDiscard()"
        (cancelled)="dismissDialog()"
      />
    }
  `,
  styleUrl: './course-goals-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseGoalsManagePageComponent {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  /** The control that opened the current dialog, to return focus to it if the action fails. */
  private opener: HTMLElement | null = null;
  /** The responses of a mutation may arrive after the user left the page: no focus work then. */
  private destroyed = false;
  private readonly i18n = inject(I18nPort);
  private readonly goalsService = inject(CourseGoalsManageService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly context = inject(CourseMarketContextService);

  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  readonly courseClosed = this.context.courseClosed(() => this.courseId());
  private readonly canMutate = this.context.canMutate(() => this.courseId());
  readonly readOnly = computed(() => !this.canMutate());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly selectedStatus = signal<string>('ALL');
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(VIEW_STORAGE_KEY, 'cards'));
  /** The cards and the rows page by different sizes. */
  readonly pageSize = computed(() =>
    this.viewMode() === 'cards' ? CARDS_PAGE_SIZE : LIST_PAGE_SIZE,
  );
  /**
   * Another course, or another view (whose page size differs), starts again from the first page,
   * so the request never asks for a page past the end of the new size.
   */
  readonly page = linkedSignal<string, number>({
    source: () => `${this.courseId()}|${this.viewMode()}`,
    computation: () => 0,
  });
  /** The page size is fixed by the backend query: the pager offers no size choice. */
  readonly noPageSizeChoices: number[] = [];

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  /** One skeleton per goal of a page, shaped like the view. */
  readonly loadingPlaceholders = computed(() =>
    Array.from({ length: this.pageSize() }, (_, i) => i),
  );

  onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
    persistViewMode(VIEW_STORAGE_KEY, mode);
  }

  onStatusChange(status: string): void {
    this.selectedStatus.set(status);
    this.page.set(0);
  }

  readonly queryStatus = computed((): GoalStatus | undefined => {
    const s = this.selectedStatus();
    return s === 'ALL' ? undefined : (s as GoalStatus);
  });

  /** `ALL` or a benefit type. */
  readonly benefitFilter = signal<string>('ALL');
  readonly searchQuery = signal('');

  /**
   * A benefit or title filter is active: the server cannot apply it, so the list asks for its
   * biggest page and filters that. ponytail: covers the first 100 goals of the status; add the
   * backend filters (TODO above) if a course ever holds more.
   */
  readonly clientFiltered = computed(
    () => this.benefitFilter() !== 'ALL' || this.searchQuery().trim() !== '',
  );

  readonly goalsResource = this.goalsService.list(
    () => (this.canEdit() ? this.courseId() : undefined),
    () => this.queryStatus(),
    () => (this.clientFiltered() ? 0 : this.page()),
    () => (this.clientFiltered() ? CLIENT_FILTER_SIZE : this.pageSize()),
  );

  readonly goals = computed((): GoalSummary[] => {
    if (this.goalsResource.error()) return [];
    return this.goalsResource.value()?.content ?? [];
  });

  readonly totalElements = computed(() =>
    this.goalsResource.error() ? 0 : (this.goalsResource.value()?.page.totalElements ?? 0),
  );

  /**
   * Clock the goal closing states are resolved against. It ticks so a goal whose deadline
   * approaches or passes while the page is open is flagged without a reload.
   */
  readonly now = signal(new Date());

  constructor() {
    const clock = setInterval(() => this.now.set(new Date()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      this.destroyed = true;
    });

    // Any mutation, filter or course change can leave the requested page past the
    // end (e.g. cancelling the only OPEN goal of the last filtered page). The pager
    // is hidden on an empty page, so the list moves back to the last page that exists.
    effect(() => {
      if (this.goalsResource.isLoading() || this.goalsResource.error()) return;
      const response = this.goalsResource.value();
      if (!response || response.content.length > 0 || untracked(() => this.clientFiltered())) {
        return;
      }
      const lastPage = Math.max(0, Math.ceil(response.page.totalElements / this.pageSize()) - 1);
      if (untracked(() => this.page()) > lastPage) this.page.set(lastPage);
    });
  }

  onPageChange(page: number): void {
    if (this.clientFiltered()) this.filteredPage.set(page);
    else this.page.set(page);
    // Keyboard users land on the new results instead of staying on the pager.
    this.results()?.nativeElement.focus();
  }

  readonly forbidden = computed(
    () => !this.canEdit() || isMarketForbidden(this.goalsResource.error()),
  );

  readonly loadingFirstTime = computed(
    () => this.goalsResource.isLoading() && !this.goalsResource.hasValue(),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalsResource.error();
    if (!err || isMarketForbidden(err)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      err,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
  });

  readonly statusOptions = computed<(GenericFilterChipOption & { readonly id: string })[]>(() => {
    this.i18n.lang();
    return STATUS_TABS.map(status => ({
      id: status,
      value: status,
      label: this.i18n.t(`marketplace.professor.goals.status.${status}`),
    }));
  });

  readonly statusTabs = this.statusOptions;

  readonly benefitOptions = computed<GenericFilterChipOption[]>(() => {
    this.i18n.lang();
    return BENEFIT_VALUES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.goals.benefit.${value}`),
      count:
        value === 'ALL'
          ? this.goals().length
          : this.goals().filter(goal => goal.benefitType === value).length,
    }));
  });

  readonly hasFilters = computed(() => this.selectedStatus() !== 'ALL' || this.clientFiltered());

  /** How many filters of the filters popover (not the search) are away from "all". */
  readonly activeFiltersCount = computed(
    () => Number(this.selectedStatus() !== 'ALL') + Number(this.benefitFilter() !== 'ALL'),
  );

  /** The loaded goals that pass the benefit filter and the title search. */
  private readonly matching = computed((): GoalSummary[] => {
    const benefit = this.benefitFilter();
    const query = searchable(this.searchQuery());
    return this.goals().filter(
      goal =>
        (benefit === 'ALL' || goal.benefitType === benefit) &&
        (!query || searchable(goal.title).includes(query)),
    );
  });

  /** Page of the filtered result; it starts again whenever a filter, the view or the course changes. */
  private readonly filteredPage = linkedSignal({
    source: () =>
      `${this.courseId()}|${this.viewMode()}|${this.selectedStatus()}|${this.benefitFilter()}|${this.searchQuery()}`,
    computation: () => 0,
  });

  /** Goals behind the count and the pager: the server total, or the filtered result. */
  readonly listTotal = computed(() =>
    this.clientFiltered() ? this.matching().length : this.totalElements(),
  );

  /** Page in view, kept inside the filtered result. */
  readonly shownPage = computed(() => {
    if (!this.clientFiltered()) return this.page();
    const last = Math.max(0, Math.ceil(this.matching().length / this.pageSize()) - 1);
    return Math.min(this.filteredPage(), last);
  });

  /** The goals in view: the server page, or the page of the filtered result. */
  readonly displayedGoals = computed((): GoalSummary[] => {
    if (!this.clientFiltered()) return this.goals();
    const start = this.shownPage() * this.pageSize();
    return this.matching().slice(start, start + this.pageSize());
  });

  /** Only the status ran on the server: then the empty page means that status has no goals. */
  readonly filteredEmptyTitle = computed(() =>
    !this.clientFiltered()
      ? 'marketplace.goals.manage.filteredEmptyTitle'
      : 'marketplace.professor.goals.noMatch',
  );

  readonly countLabel = computed(() => {
    this.i18n.lang();
    const count = this.listTotal();
    return count === 1
      ? this.i18n.t('marketplace.professor.goals.countOne')
      : this.i18n.t('marketplace.professor.goals.countMany', { count });
  });

  readonly createLink = computed(() => this.link(this.courseId(), 'goals', 'publish'));

  clearFilters(): void {
    this.searchQuery.set('');
    this.clearPanelFilters();
  }

  /** Resets the filters of the popover and leaves the search as it is. */
  clearPanelFilters(): void {
    this.benefitFilter.set('ALL');
    this.onStatusChange('ALL');
  }

  // Action modals state
  readonly publishModalOpen = signal(false);
  private readonly publishTargetId = signal<number | null>(null);
  readonly cancelModalOpen = signal(false);
  readonly discardModalOpen = signal(false);
  readonly activeGoalId = signal<number | null>(null);
  readonly actionInFlight = signal<number | null>(null);

  openPublishModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.publishTargetId.set(goalId);
    this.publishModalOpen.set(true);
  }

  confirmPublish(): void {
    const goalId = this.publishTargetId();
    this.publishTargetId.set(null);
    if (goalId !== null) this.onPublishDraft(goalId);
  }

  onPublishDraft(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.actionInFlight.set(goalId);
    this.focusStableTarget();
    this.goalsService.publish(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.published'));
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  /**
   * The kit removes the focused dialog on confirm and the trigger is disabled while the request
   * runs, so focus would sit on <body> until the response. Focus moves to a stable page target
   * right away and stays there when the request succeeds.
   */
  private focusStableTarget(): void {
    if (this.destroyed) return;
    afterNextRender(
      () => {
        if (!this.destroyed) this.results()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Returns focus to the recorded trigger when it is still there and enabled (the dialog was
   * dismissed or the request failed; it re-enables once the in-flight state clears), otherwise to
   * the stable page target.
   */
  private restoreFocus(): void {
    const opener = this.opener;
    this.opener = null;
    if (this.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyed) return;
        if (opener?.isConnected && !opener.matches(':disabled')) opener.focus();
        else this.results()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  openCancelModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.activeGoalId.set(goalId);
    this.cancelModalOpen.set(true);
  }

  openDiscardModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.activeGoalId.set(goalId);
    this.discardModalOpen.set(true);
  }

  /** The dialog was dismissed (button or Esc): nothing was sent, focus goes back to the trigger. */
  dismissDialog(): void {
    this.closeModals();
    this.publishTargetId.set(null);
    this.restoreFocus();
  }

  closeModals(): void {
    this.cancelModalOpen.set(false);
    this.discardModalOpen.set(false);
    this.activeGoalId.set(null);
  }

  confirmCancel(): void {
    const goalId = this.activeGoalId();
    if (!goalId || this.readOnly() || this.actionInFlight() !== null) return;

    this.actionInFlight.set(goalId);

    this.focusStableTarget();
    this.goalsService.cancel(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.closeModals();
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.cancelled'));
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  confirmDiscard(): void {
    const goalId = this.activeGoalId();
    if (!goalId || this.readOnly() || this.actionInFlight() !== null) return;

    this.actionInFlight.set(goalId);

    this.focusStableTarget();
    this.goalsService.discard(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.closeModals();
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.discarded'));
        if (!this.clientFiltered() && this.goals().length === 1 && this.page() > 0) {
          this.page.update(p => p - 1);
        }
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }
}
