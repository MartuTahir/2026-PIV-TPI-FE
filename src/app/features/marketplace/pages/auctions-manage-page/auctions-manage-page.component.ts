import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Observable, switchMap } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericDateTimeField,
  GenericEmptyState,
  GenericIcon,
  GenericModal,
  GenericPagination,
  GenericSearchField,
  GenericFilterChipOption,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { nowDateTimeValue, RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { localDateTimeValue, toAuctionStart } from '../../data-access/auction-form';
import {
  AuctionDraftSort,
  AuctionListItem,
  AuctionResponse,
} from '../../data-access/auction-manage.models';
import { AuctionManageService } from '../../data-access/auction-manage.service';
import {
  AUCTION_STATUS_GROUPS,
  AuctionAction,
  AuctionCardView,
  auctionStatusGroup,
  compareAuctionsBySchedule,
  formatAuctionDateTime,
  toAuctionCardView,
} from '../../data-access/auction-manage-view';
import { searchable } from '../../data-access/catalog-search';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { createMarketCelebration } from '../../data-access/market-celebration';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { AuctionCardComponent } from '../../ui/auction-card/auction-card.component';
import { AuctionRowComponent } from '../../ui/auction-row/auction-row.component';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { ManageMarketFilterComponent } from '../../ui/manage-market-filter/manage-market-filter.component';
import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { ManageMarketNavComponent } from '../manage-market-nav/manage-market-nav.component';

import { injectManageMarketLink } from '../../data-access/manage-market-link';

const PAGE_SIZE = 8;
const VIEW_KEY = 'tpi.view.marketplace.auctions';

/** Staff lists are read whole (bounded per course) and filtered on the page. */
const LIST_SIZE = 100;
/** Minutes between the time options of the schedule dialog. */
const SCHEDULE_MINUTE_STEP = 5;
/**
 * Margin of the suggested opening, so it is still in the future when the dialog is confirmed:
 * tpi-market refuses a start that is not (MARKET_AUCTION_START_NOT_IN_FUTURE).
 */
const SCHEDULE_LEAD_MINUTES = 10;
const MODES = ['ALL', 'VISIBLE', 'BLIND'] as const;
const SORTS = ['schedule', 'updated', 'created'] as const;

/** Status groups only the history of ended and cancelled auctions lists. */
const HISTORY_GROUPS: ReadonlySet<string> = new Set(['ENDED', 'CANCELLED']);
type AuctionSort = (typeof SORTS)[number];

/** Server order of the drafts for each order of the page. */
const DRAFT_SORT: Readonly<Record<AuctionSort, AuctionDraftSort>> = {
  schedule: 'schedule',
  updated: 'updated_desc',
  created: 'created_desc',
};

/**
 * Subastas section of the professor market: open auctions (`GET /auctions`), drafts and scheduled
 * ones (`GET /auctions/drafts`) and the ended and cancelled ones (history, still missing in
 * tpi-market) in one list, with state and bidding filters, search, order, cards or rows, and the
 * actions of each state behind a confirmation: open a draft now, schedule it, discard it, cancel
 * a scheduled or open auction.
 */
@Component({
  selector: 'app-auctions-manage-page',
  imports: [
    AnnouncePaginationDirective,
    AuctionCardComponent,
    AuctionRowComponent,
    CourseClosedNoticeComponent,
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericDateTimeField,
    GenericEmptyState,
    GenericIcon,
    GenericModal,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericViewToggle,
    ManageForbiddenStateComponent,
    ManageMarketFilterComponent,
    ManageMarketFrameComponent,
    ManageMarketNavComponent,
    OverlayFocusDirective,
    RouterLink,
    TPipe,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="page">
        <app-manage-market-nav [courseId]="courseId()" section="auctions" />

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (contextFailed()) {
          <!-- Without the course the page cannot tell what the user may do, so it offers no action. -->
          <generic-callout
            class="course-failed"
            tone="danger"
            [title]="'marketplace.manage.cohortFailedTitle' | t"
          >
            <p>{{ 'marketplace.manage.cohortFailedAuctions' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="retryContext()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        }

        @if (loadingFirstTime()) {
          <div aria-busy="true">
            <div class="auctions-grid" aria-hidden="true" [attr.data-view]="view()">
              @for (placeholder of placeholders; track placeholder) {
                @if (view() === 'list') {
                  <generic-skeleton variant="text" [lines]="2" />
                } @else {
                  <generic-skeleton variant="card" />
                }
              }
            </div>
          </div>
          <p class="tpi-sr-only" role="status">
            {{ 'marketplace.professor.auctions.loading' | t }}
          </p>
        } @else if (errorMessage(); as message) {
          <app-error-state
            [title]="'marketplace.professor.auctions.loadFailedTitle' | t"
            [description]="message"
            [retryLabel]="'common.actions.retry' | t"
            (retry)="reloadAll()"
          />
        } @else if (auctions().length === 0) {
          <generic-empty-state
            [title]="'marketplace.professor.auctions.emptyTitle' | t"
            [description]="'marketplace.professor.auctions.emptyDescription' | t"
          >
            @if (!readOnly()) {
              <a action genericButton variant="primary" size="sm" [routerLink]="createLink()">
                {{ 'marketplace.professor.auctions.createFirst' | t }}
              </a>
            }
          </generic-empty-state>
        } @else {
          <app-manage-market-frame
            [filtersLabel]="'marketplace.professor.nav.filters' | t"
            [resultsLabel]="'marketplace.professor.nav.results' | t"
            [activeFilters]="activeFiltersCount()"
            (filtersCleared)="clearPanelFilters()"
          >
            <generic-search-field
              search
              [label]="'marketplace.professor.auctions.searchLabel' | t"
              [clearLabel]="'marketplace.manage.clearSearch' | t"
              [placeholder]="'marketplace.professor.auctions.searchPlaceholder' | t"
              [(value)]="searchQuery"
            />

            <ng-container filters>
              <app-manage-market-filter
                [label]="'marketplace.professor.auctions.statusLabel' | t"
                [options]="statusOptions()"
                [value]="statusFilter()"
                (valueChange)="statusFilter.set($event)"
              />
              <app-manage-market-filter
                [label]="'marketplace.professor.auctions.modeLabel' | t"
                [options]="modeOptions()"
                [value]="modeFilter()"
                (valueChange)="modeFilter.set($event)"
              />
            </ng-container>

            <ng-container toolbar>
              <p class="count" role="status">{{ countLabel() }}</p>
              <generic-select
                [ariaLabel]="'marketplace.professor.auctions.sortLabel' | t"
                [options]="sortOptions()"
                [value]="sort()"
                (valueChange)="onSortChange($event)"
              />
              <generic-view-toggle
                class="view-toggle"
                size="control"
                [groupLabel]="'marketplace.professor.auctions.viewLabel' | t"
                [cardsLabel]="'marketplace.catalog.store.viewCards' | t"
                [cardsTitle]="'marketplace.catalog.store.viewCardsTitle' | t"
                [listLabel]="'marketplace.catalog.store.viewList' | t"
                [listTitle]="'marketplace.catalog.store.viewListTitle' | t"
                [mode]="view()"
                (modeChange)="onViewChange($event)"
              />
              @if (!readOnly()) {
                <a genericButton variant="primary" [routerLink]="createLink()">
                  <generic-icon name="plus" [size]="18" />
                  {{ 'marketplace.professor.auctions.create' | t }}
                </a>
              }
            </ng-container>

            @if (historyUnavailable()) {
              <!-- TODO(backend): GET /auctions/history is missing; ended ones cannot be listed. -->
              <generic-callout tone="info" density="compact" [live]="false">
                <p>{{ 'marketplace.professor.auctions.historyUnavailable' | t }}</p>
              </generic-callout>
            }

            @if (displayed().length === 0) {
              <generic-empty-state
                [title]="'marketplace.professor.auctions.noMatch' | t"
                [description]="'marketplace.professor.auctions.noMatchHint' | t"
              >
                <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                  {{ 'common.actions.clearFilters' | t }}
                </generic-button>
              </generic-empty-state>
            } @else if (view() === 'cards') {
              <ul
                class="auctions-grid"
                [attr.aria-label]="'marketplace.professor.nav.auctions' | t"
              >
                @for (auction of pageItems(); track auction.id) {
                  <li>
                    <app-auction-card
                      [attr.data-celebrate]="celebration.active().has(auction.id) ? true : null"
                      [auction]="auction"
                      [detailLink]="detailLink(auction.id)"
                      [readOnly]="readOnly()"
                      [busy]="busyId() === auction.id"
                      (action)="onAction(auction, $event)"
                    />
                  </li>
                }
              </ul>
            } @else {
              <ul
                class="auctions-list"
                [attr.aria-label]="'marketplace.professor.nav.auctions' | t"
              >
                @for (auction of pageItems(); track auction.id) {
                  <li>
                    <app-auction-row
                      [auction]="auction"
                      [detailLink]="detailLink(auction.id)"
                      [readOnly]="readOnly()"
                      [busy]="busyId() === auction.id"
                      (action)="onAction(auction, $event)"
                    />
                  </li>
                }
              </ul>
            }

            @if (displayed().length > pageSize) {
              <div class="pager">
                <generic-pagination
                  appAnnouncePagination
                  [noun]="'marketplace.professor.auctions.noun' | t"
                  [total]="displayed().length"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="[]"
                  [page]="page()"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                  (pageChange)="requestedPage.set($event)"
                />
              </div>
            }
          </app-manage-market-frame>
        }
      </section>

      <generic-confirm-modal
        [(open)]="openNowOpen"
        [title]="'marketplace.professor.auctions.modals.openTitle' | t"
        [message]="'marketplace.professor.auctions.modals.openBody' | t"
        [confirmLabel]="'marketplace.professor.auctions.modals.openConfirm' | t"
        [cancelLabel]="'marketplace.professor.auctions.modals.back' | t"
        (confirmed)="confirmOpenNow()"
        (cancelled)="target.set(null)"
      />
      <generic-confirm-modal
        destructive
        [(open)]="cancelOpen"
        [title]="'marketplace.professor.auctions.modals.cancelTitle' | t"
        [message]="'marketplace.professor.auctions.modals.cancelBody' | t"
        [confirmLabel]="'marketplace.professor.auctions.modals.cancelConfirm' | t"
        [cancelLabel]="'marketplace.professor.auctions.modals.keep' | t"
        (confirmed)="confirmCancel()"
        (cancelled)="target.set(null)"
      />
      <generic-confirm-modal
        destructive
        [(open)]="discardOpen"
        [title]="'marketplace.professor.auctions.modals.discardTitle' | t"
        [message]="'marketplace.professor.auctions.modals.discardBody' | t"
        [confirmLabel]="'marketplace.professor.auctions.modals.discardConfirm' | t"
        [cancelLabel]="'marketplace.professor.auctions.modals.keepDraft' | t"
        (confirmed)="confirmCancel()"
        (cancelled)="target.set(null)"
      />
      <!-- Asks for a value and waits for the server: GenericModal, not GenericConfirmModal. -->
      <generic-modal
        size="sm"
        [(open)]="scheduleOpen"
        [title]="'marketplace.professor.auctions.modals.scheduleTitle' | t"
        [dismissable]="busyId() === null"
        [closeLabel]="'common.actions.close' | t"
        (closed)="target.set(null)"
      >
        <div class="schedule-body">
          <p>{{ 'marketplace.professor.auctions.modals.scheduleBody' | t }}</p>
          @if (scheduleFailure(); as failure) {
            <!-- The dialog stays open with the chosen date: the failure is told here, not in a toast. -->
            <generic-callout tone="danger" density="compact">{{ failure }}</generic-callout>
          }
          <generic-date-time-field
            [required]="true"
            [label]="'marketplace.professor.auctions.modals.scheduleLabel' | t"
            [min]="minStart()"
            [minuteStep]="scheduleMinuteStep"
            [error]="scheduleError()"
            [(value)]="scheduleAt"
          />
        </div>
        <div footer class="modal-footer">
          <generic-button
            variant="ghost"
            [disabled]="busyId() !== null"
            (click)="scheduleOpen.set(false)"
          >
            {{ 'marketplace.professor.auctions.modals.back' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            [disabled]="busyId() !== null"
            (click)="confirmSchedule()"
          >
            {{
              (busyId() !== null
                ? 'marketplace.professor.auctions.modals.scheduling'
                : 'marketplace.professor.auctions.modals.scheduleConfirm'
              ) | t
            }}
          </generic-button>
        </div>
      </generic-modal>
    }
  `,
  styleUrl: './auctions-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuctionsManagePageComponent {
  readonly celebration = createMarketCelebration<string>();
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(AuctionManageService);
  private readonly permissions = inject(PermissionsService);
  private readonly context = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  readonly courseClosed = this.context.courseClosed(() => this.courseId());
  private readonly canMutate = this.context.canMutate(() => this.courseId());
  readonly readOnly = computed(() => !this.canMutate());

  /** The course lookup failed: the page cannot say what the user may do, so it says so. */
  protected readonly contextFailed = this.context.courseFailed(() => this.courseId());

  protected retryContext(): void {
    this.context.retryCourse(this.courseId());
  }
  private readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));
  private readonly course = (): string | undefined =>
    this.canEdit() ? this.courseId() : undefined;

  readonly statusFilter = signal<string>('ALL');
  readonly modeFilter = signal<string>('ALL');
  readonly searchQuery = signal('');
  readonly sort = signal<AuctionSort>('schedule');
  /** Cards by default; the choice is remembered for the next visit. */
  readonly view = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'cards'));
  readonly pageSize = PAGE_SIZE;
  /** One skeleton per auction of a page, shaped like the view. */
  protected readonly placeholders = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  readonly open = this.service.openAuctions(this.course);
  readonly drafts = this.service.drafts(this.course, {
    sort: () => DRAFT_SORT[this.sort()],
    size: () => LIST_SIZE,
  });
  readonly history = this.service.history(this.course, { size: () => LIST_SIZE });

  readonly forbidden = computed(
    () =>
      !this.canEdit() ||
      isMarketForbidden(this.open.error()) ||
      isMarketForbidden(this.drafts.error()),
  );

  readonly loadingFirstTime = computed(
    () =>
      (this.open.isLoading() && !this.open.hasValue()) ||
      (this.drafts.isLoading() && !this.drafts.hasValue()),
  );

  readonly errorMessage = computed(() => {
    const error = this.open.error() ?? this.drafts.error();
    if (!error || isMarketForbidden(error)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.professor.auctions.loadFallback'),
    );
  });

  /** The history is optional: while the backend lacks it, the list shows the rest. */
  readonly historyUnavailable = computed(() => !!this.history.error());

  /** Every auction of the course, in the chosen order. */
  readonly auctions = computed((): AuctionListItem[] => {
    const open = this.open.error() ? [] : (this.open.value() ?? []);
    const drafts = this.drafts.error() ? [] : (this.drafts.value()?.content ?? []);
    const ended = this.history.error() ? [] : (this.history.value()?.content ?? []);
    const all: AuctionListItem[] = [...open, ...drafts, ...ended];
    // TODO(backend): AuctionResponseDto has no created_at/updated_at, so only the drafts follow
    // "Última edición" and "Más antiguas" (server order); the rest keep the schedule order.
    return this.sort() === 'schedule'
      ? [...all].sort(compareAuctionsBySchedule)
      : [...drafts, ...[...open, ...ended].sort(compareAuctionsBySchedule)];
  });

  private readonly ofMode = computed(() => {
    const mode = this.modeFilter();
    return mode === 'ALL'
      ? this.auctions()
      : this.auctions().filter(auction => auction.mode === mode);
  });

  /**
   * Without the history (TODO(backend) in `AuctionManageService.history`) the ended and
   * cancelled groups would always count 0 and filter to an empty list, as if there were none:
   * they are left out unless another list brought one, or the person had already chosen it.
   */
  readonly statusOptions = computed((): GenericFilterChipOption[] => {
    this.i18n.lang();
    const historyMissing = this.historyUnavailable();
    return (['ALL', ...AUCTION_STATUS_GROUPS] as const)
      .map(value => ({
        value,
        label: this.i18n.t(`marketplace.professor.auctions.group.${value}`),
        count:
          value === 'ALL'
            ? this.ofMode().length
            : this.ofMode().filter(auction => auctionStatusGroup(auction.status) === value).length,
      }))
      .filter(
        option =>
          !historyMissing ||
          !HISTORY_GROUPS.has(option.value) ||
          option.count > 0 ||
          option.value === this.statusFilter(),
      );
  });

  readonly modeOptions = computed((): GenericFilterChipOption[] => {
    this.i18n.lang();
    return MODES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.auctions.modeFilter.${value}`),
      count:
        value === 'ALL'
          ? this.auctions().length
          : this.auctions().filter(auction => auction.mode === value).length,
    }));
  });

  readonly sortOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return SORTS.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.auctions.sort.${value}`),
    }));
  });

  readonly hasFilters = computed(
    () =>
      this.statusFilter() !== 'ALL' ||
      this.modeFilter() !== 'ALL' ||
      this.searchQuery().trim() !== '',
  );

  /** How many filters of the filters popover (not the search) are away from "all". */
  readonly activeFiltersCount = computed(
    () => Number(this.statusFilter() !== 'ALL') + Number(this.modeFilter() !== 'ALL'),
  );

  readonly displayed = computed((): AuctionCardView[] => {
    this.i18n.lang();
    const status = this.statusFilter();
    const query = searchable(this.searchQuery());
    return this.ofMode()
      .filter(
        auction =>
          (status === 'ALL' || auctionStatusGroup(auction.status) === status) &&
          (!query || searchable(auction.lot?.name).includes(query)),
      )
      .map(auction => toAuctionCardView(this.i18n, this.format, auction));
  });

  readonly requestedPage = linkedSignal({
    source: () =>
      `${this.statusFilter()}|${this.modeFilter()}|${this.searchQuery()}|${this.sort()}`,
    computation: () => 0,
  });

  readonly page = computed(() => {
    const last = Math.max(0, Math.ceil(this.displayed().length / PAGE_SIZE) - 1);
    return Math.min(this.requestedPage(), last);
  });

  readonly pageItems = computed(() => {
    const start = this.page() * PAGE_SIZE;
    return this.displayed().slice(start, start + PAGE_SIZE);
  });

  readonly countLabel = computed(() => {
    this.i18n.lang();
    const count = this.displayed().length;
    return count === 1
      ? this.i18n.t('marketplace.professor.auctions.countOne')
      : this.i18n.t('marketplace.professor.auctions.countMany', { count });
  });

  readonly createLink = computed(() => this.link(this.courseId(), 'auctions', 'new'));

  // Actions --------------------------------------------------------------------------------------

  /** The auction an open dialog is about. */
  readonly target = signal<AuctionCardView | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly openNowOpen = signal(false);
  readonly cancelOpen = signal(false);
  readonly discardOpen = signal(false);
  readonly scheduleOpen = signal(false);
  /** Opening typed in the schedule dialog (`yyyy-MM-ddTHH:mm`). */
  readonly scheduleAt = signal('');
  private readonly scheduleTried = signal(false);
  /** Why the last schedule attempt failed; the dialog stays open with the chosen date. */
  readonly scheduleFailure = signal<string | null>(null);

  readonly scheduleError = computed(() => {
    this.i18n.lang();
    return this.scheduleTried() && !this.scheduleAt()
      ? this.i18n.t('marketplace.professor.auctions.modals.scheduleRequired')
      : '';
  });

  /** Earliest opening the dialog offers: now in local time, to the minute, read on each open. */
  readonly minStart = linkedSignal({
    source: this.scheduleOpen,
    computation: () => localDateTimeValue(new Date()),
  });
  protected readonly scheduleMinuteStep = SCHEDULE_MINUTE_STEP;

  /**
   * Opening the dialog suggests: today, `SCHEDULE_LEAD_MINUTES` ahead and on the next time option,
   * never before `minStart`. The professor only moves what differs.
   */
  private suggestedScheduleAt(): string {
    const lead = new Date(Date.now() + SCHEDULE_LEAD_MINUTES * 60_000);
    const suggested = nowDateTimeValue(lead, SCHEDULE_MINUTE_STEP);
    const min = this.minStart();
    return suggested < min ? min : suggested;
  }

  detailLink(id: string): readonly unknown[] {
    return this.link(this.courseId(), 'auctions', id);
  }

  onViewChange(mode: ViewMode): void {
    this.view.set(mode);
    persistViewMode(VIEW_KEY, mode);
  }

  onSortChange(value: string): void {
    const sort = SORTS.find(candidate => candidate === value);
    if (sort) this.sort.set(sort);
  }

  clearFilters(): void {
    this.clearPanelFilters();
    this.searchQuery.set('');
  }

  /** Resets the filters of the popover and leaves the search as it is. */
  clearPanelFilters(): void {
    this.statusFilter.set('ALL');
    this.modeFilter.set('ALL');
  }

  reloadAll(): void {
    this.open.reload();
    this.drafts.reload();
    this.history.reload();
  }

  onAction(auction: AuctionCardView, action: AuctionAction): void {
    if (this.readOnly() || this.busyId() !== null) return;
    this.target.set(auction);
    switch (action) {
      case 'openNow':
        this.openNowOpen.set(true);
        break;
      case 'schedule':
        this.scheduleTried.set(false);
        this.scheduleFailure.set(null);
        this.scheduleOpen.set(true);
        // Read after opening, so `minStart` is already the one of this open.
        this.scheduleAt.set(this.suggestedScheduleAt());
        break;
      case 'cancel':
        this.cancelOpen.set(true);
        break;
      case 'discard':
        this.discardOpen.set(true);
        break;
      case 'edit':
        this.target.set(null);
        void this.router.navigate([...this.detailLink(auction.id), 'edit']);
        break;
    }
  }

  confirmOpenNow(): void {
    this.run(
      (course, auction) =>
        this.versioned(course, auction, version =>
          this.service.openNow(course, auction.id, { version }),
        ),
      () => this.i18n.t('marketplace.professor.auctions.toasts.opened'),
    );
  }

  /** Cancels a scheduled or open auction, or discards a draft (the same command). */
  confirmCancel(): void {
    const draft = this.target()?.status === 'DRAFT';
    this.run(
      (course, auction) =>
        this.versioned(course, auction, version =>
          this.service.cancel(course, auction.id, { version }),
        ),
      () =>
        this.i18n.t(
          draft
            ? 'marketplace.professor.auctions.toasts.discarded'
            : 'marketplace.professor.auctions.toasts.cancelled',
        ),
    );
  }

  confirmSchedule(): void {
    this.scheduleTried.set(true);
    const at = this.scheduleAt();
    if (!at) return;
    const start = toAuctionStart(at);
    this.scheduleFailure.set(null);
    this.run(
      (course, auction) =>
        this.versioned(course, auction, version =>
          this.service.schedule(course, auction.id, { scheduledStartAt: start, version }),
        ),
      () =>
        this.i18n.t('marketplace.professor.auctions.toasts.scheduled', {
          date: formatAuctionDateTime(start, this.format),
        }),
      () => this.scheduleOpen.set(false),
      message => this.scheduleFailure.set(message),
    );
  }

  /** The list copy may lack the version: it is read from `GET /{id}` first, never guessed. */
  private versioned(
    course: string,
    auction: AuctionCardView,
    command: (version: number) => Observable<AuctionResponse>,
  ): Observable<AuctionResponse> {
    return this.service.versionOf(course, auction.id, auction.version).pipe(switchMap(command));
  }

  /**
   * Sends one command for the target auction, then says what happened and reads every list again.
   * `done` runs after a success; a failure goes to `failed` when given (a dialog that keeps what was
   * typed), otherwise `done` runs too and the failure is a toast.
   */
  private run(
    command: (course: string, auction: AuctionCardView) => Observable<AuctionResponse>,
    success: () => string,
    done: () => void = () => undefined,
    failed?: (message: string) => void,
  ): void {
    const auction = this.target();
    if (!auction || this.readOnly() || this.busyId() !== null) return;
    this.busyId.set(auction.id);
    command(this.courseId(), auction).subscribe({
      next: updated => {
        if (updated.status === 'OPEN' || updated.status === 'SCHEDULED')
          this.celebration.play(auction.id);
        this.busyId.set(null);
        this.target.set(null);
        done();
        this.toast.success(success());
        this.reloadAll();
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        const message = marketErrorMessage(
          this.i18n,
          error,
          this.i18n.t('marketplace.professor.auctions.toasts.error'),
        );
        if (failed) {
          failed(message);
          return;
        }
        done();
        this.toast.error(message);
      },
    });
  }
}
