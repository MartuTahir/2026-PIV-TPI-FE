import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import {
  GenericItemIcon,
  GenericEmptyState,
  GenericIcon,
  GenericSearchField,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { StudentAuctionItem } from '../../data-access/course-auctions-student.models';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
<<<<<<< HEAD
=======
import { parseMarketDateTime } from '../../data-access/offer-publication';
>>>>>>> origin/develop
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { FitToWindowDirective } from '../../ui/fit-to-window/fit-to-window.directive';
import { StudentAuctionCardComponent } from '../../ui/student-auction-card/student-auction-card.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';

type ScopeFilter = 'ALL' | 'MINE';
type ModeFilter = 'ALL' | 'VISIBLE' | 'BLIND';

const PARTICIPATING_STATUSES: ReadonlySet<string> = new Set([
  'ACTIVE',
  'OUTBID',
  'WINNING',
  'HOLD_REQUESTED',
]);

/**
 * Bids whose coins Accounting still holds: an outbid one keeps its hold until closing. WINNING is
 * left out: tpi-market sets it at settlement, together with the charge, so those coins are spent.
 */
const HELD_STATUSES: ReadonlySet<string> = new Set(['ACTIVE', 'OUTBID']);

/**
 * Bids whose coins Accounting still holds: an outbid one keeps its hold until closing. WINNING is
 * left out: tpi-market sets it at settlement, together with the charge, so those coins are spent.
 */
const HELD_STATUSES: ReadonlySet<string> = new Set(['ACTIVE', 'OUTBID']);

/**
 * Determines whether an auction is already closed.
 */
export function isAuctionClosed(auction: StudentAuctionItem, now: number = Date.now()): boolean {
  if (auction.status && auction.status !== 'OPEN') return true;
  // tpi-market sends zoneless UTC: `new Date` would read it in the browser's zone.
  const endsAt = parseMarketDateTime(auction.endsAt)?.getTime();
  return endsAt === undefined || endsAt <= now;
}

function lotNameOf(auction: StudentAuctionItem): string {
  return auction.lot?.name ?? auction.lot?.templateId ?? '';
}

/** Auctions per page, in both the cards and the list view. */
const PAGE_SIZE = 3;
const VIEW_PREF_KEY = 'tpi.view.marketplace.auctions-student';

/** Initial delay before the first status poll of a pending auction bid. */
export const BID_INITIAL_POLL_DELAY_MS = 800;

/**
 * Growing delays (ms) for polling getOwnBid when a bid is PENDING.
 * Total polling window spans ~30s (800ms initial + 29s across 9 retries).
 */
export const BID_POLL_DELAYS: readonly number[] = [
  1000, 1000, 2000, 2000, 3000, 5000, 5000, 5000, 5000,
];

function readViewPref(): ViewMode {
  try {
    const val = localStorage.getItem(VIEW_PREF_KEY);
    return val === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

function writeViewPref(view: ViewMode): void {
  try {
    localStorage.setItem(VIEW_PREF_KEY, view);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/** The stages of an auction, in order, as the legend above the results names them. */
const STAGE_LEGEND = ['green', 'yellow', 'red', 'bordo', 'closed'] as const;

/**
 * Course auctions page for students: browse open auctions, filter by scope/mode and switch between
 * cards and list presentation. Each auction opens its own detail page, where the bidding is.
 */
@Component({
  selector: 'app-course-auctions-student-page',
  host: { 'data-market-viewport': '' },
  imports: [
    GenericItemIcon,
    AnnouncePaginationDirective,
    ManageMarketFrameComponent,
    ErrorStateComponent,
    FitToWindowDirective,
    GenericEmptyState,
    GenericIcon,
    GenericSearchField,
    GenericPagination,
    GenericRadioGroup,
    GenericSkeleton,
    GenericViewToggle,
    MarketHeaderComponent,
    HelpHintComponent,
    StudentAuctionCardComponent,
    TPipe,
  ],
  template: `
    <app-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
    />

    <section
      class="auctions-page"
      [appFitToWindow]="fitContent()"
      fitFill
      [attr.aria-label]="'marketplace.studentAuctions.title' | t"
    >
      <div class="page-head">
        <div class="head-text">
          <div class="title-with-hint">
            <h2 class="page-title">{{ 'marketplace.studentAuctions.title' | t }}</h2>
            <app-help-hint [topic]="helpTopics.auctions" />
          </div>
        </div>

        <div class="head-actions">
          <div class="head-stats">
            <div class="stat-chip" [class.active]="reservedInBids() > 0">
              <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
              <span>
                {{
                  'marketplace.studentAuctions.stats.reservedInBids'
                    | t: { amount: reservedInBidsText() }
                }}
              </span>
            </div>
            <div class="stat-chip">
              <generic-icon name="clock" [size]="14" />
              <span>
                {{
                  'marketplace.studentAuctions.stats.closingSoon' | t: { count: closingSoonCount() }
                }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <app-manage-market-frame
        [filtersLabel]="'marketplace.studentAuctions.filtersAria' | t"
        [resultsLabel]="'marketplace.studentAuctions.title' | t"
        [activeFilters]="(scope() !== 'ALL' ? 1 : 0) + (mode() !== 'ALL' ? 1 : 0)"
        (filtersCleared)="clearFilters()"
      >
        <generic-search-field
          search
          [label]="'marketplace.studentAuctions.searchLabel' | t"
          [placeholder]="'marketplace.studentAuctions.searchPlaceholder' | t"
          [clearLabel]="'marketplace.catalog.store.clearSearch' | t"
          [value]="search()"
          (valueChange)="setSearch($event)"
        />
        <ng-container filters>
          <generic-radio-group
            name="auction-scope"
            [label]="'marketplace.studentAuctions.scopeLabel' | t"
            [options]="scopeOptions()"
            [value]="scope()"
            (valueChange)="setScope($event)"
          />

          <generic-radio-group
            name="auction-mode"
            [label]="'marketplace.studentAuctions.modeLabel' | t"
            [options]="modeOptions()"
            [value]="mode()"
            (valueChange)="setMode($event)"
          />
        </ng-container>
        <ng-container toolbar>
          <p class="count" role="status">
            {{ 'marketplace.studentAuctions.results' | t: { n: shown().length } }}
          </p>
          <generic-view-toggle
            size="control"
            [mode]="viewMode()"
            [groupLabel]="'marketplace.studentAuctions.viewToggle.group' | t"
            [cardsLabel]="'marketplace.studentAuctions.viewToggle.cards' | t"
            [cardsTitle]="'marketplace.studentAuctions.viewToggle.cardsTitle' | t"
            [listLabel]="'marketplace.studentAuctions.viewToggle.list' | t"
            [listTitle]="'marketplace.studentAuctions.viewToggle.listTitle' | t"
            (modeChange)="setViewMode($event)"
          />
        </ng-container>
        <section
          class="results"
          aria-labelledby="auctions-count"
          [attr.aria-busy]="auctionsResource.isLoading()"
        >
          <p id="auctions-count" class="tpi-sr-only" role="status">
            {{ 'marketplace.studentAuctions.results' | t: { n: shown().length } }}
          </p>

          @if (auctionsResource.isLoading() && !auctionsResource.hasValue()) {
            <div class="loading-grid">
              @for (item of loadingPlaceholders; track item) {
                <generic-skeleton variant="card" />
              }
            </div>
          } @else if (auctionsResource.error()) {
            <app-error-state
              class="empty"
              [title]="'marketplace.studentAuctions.loadFailedTitle' | t"
              [description]="'marketplace.studentAuctions.loadFailedDescription' | t"
              [retryLabel]="'marketplace.studentAuctions.retry' | t"
              (retry)="retry()"
            />
          } @else {
            <ul class="legend" [attr.aria-label]="'marketplace.studentAuctions.legend.label' | t">
              @for (stage of stageLegend; track stage) {
                <li class="legend-item" [attr.data-stage]="stage">
                  {{ 'marketplace.studentAuctions.legend.' + stage | t }}
                </li>
              }
            </ul>

            @if (viewMode() === 'cards') {
              <div class="cards" role="list">
                @for (auction of pageAuctions(); track auction.id) {
                  <app-student-auction-card
                    role="listitem"
                    [auction]="auction"
                    [courseId]="courseId()"
                    [now]="now()"
                    [myBid]="ownBids()[auction.id]"
                  />
                } @empty {
                  <generic-empty-state
                    class="empty"
                    [title]="emptyState().title | t"
                    [description]="emptyState().description | t"
                  />
                }
              </div>
            } @else {
              <div class="list-rows" role="list">
                @for (auction of pageAuctions(); track auction.id) {
                  <app-student-auction-card
                    role="listitem"
                    layout="row"
                    [auction]="auction"
                    [courseId]="courseId()"
                    [now]="now()"
                    [myBid]="ownBids()[auction.id]"
                  />
                } @empty {
                  <generic-empty-state
                    class="empty"
                    [title]="emptyState().title | t"
                    [description]="emptyState().description | t"
                  />
                }
              </div>
            }

            @if (shown().length > 0) {
              <div class="pagination-wrapper">
                <generic-pagination
                  appAnnouncePagination
                  [page]="currentPage()"
                  [pageSize]="pageSize"
                  [total]="shown().length"
                  [noun]="'marketplace.studentAuctions.noun' | t"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                  (pageChange)="page.set($event)"
                />
              </div>
            }
          }
        </section>
      </app-manage-market-frame>
    </section>
  `,
  styleUrl: './course-auctions-student-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAuctionsStudentPageComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly context = inject(CourseMarketContextService);
  private readonly headerData = inject(MarketHeaderDataService);
  private readonly auctionService = inject(CourseAuctionsStudentService);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;

  protected readonly pageSize = PAGE_SIZE;
  protected readonly stageLegend = STAGE_LEGEND;
  protected readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, i) => i);

  protected readonly scope = signal<ScopeFilter>('ALL');
  protected readonly mode = signal<ModeFilter>('ALL');
  protected readonly search = signal('');
  protected readonly page = signal(0);
  protected readonly viewMode = signal<ViewMode>(readViewPref());

  readonly fitContent = computed(() =>
    [
      this.scope(),
      this.mode(),
      this.search(),
      this.page(),
      this.viewMode(),
      this.pageAuctions().length,
      this.shown().length,
      this.auctionsResource.isLoading(),
      !!this.auctionsResource.error(),
      this.i18n.lang(),
    ]
      .map(String)
      .join('|'),
  );

  protected readonly ownBids = signal<Record<string, number | undefined>>({});
  /** Own bids whose coins Accounting holds: an outbid bid keeps its hold until the auction closes. */
  private readonly heldBids = signal<Record<string, number>>({});
<<<<<<< HEAD
  private readonly bidKeys = new Map<string, string>();
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private pollSub: Subscription | null = null;
  private isDestroyed = false;
=======
>>>>>>> origin/develop

  protected readonly auctionsResource = this.auctionService.openAuctions(() => this.courseId());

  protected readonly auctions = computed<StudentAuctionItem[]>(
    () => valueOr(this.auctionsResource, undefined) ?? [],
  );

  /** The single clock of the page: the cards' countdowns tick from it, once a second. */
  protected readonly now = signal(Date.now());

  protected readonly myBidsCount = computed(() => Object.keys(this.ownBids()).length);

  /** Coins still held by the student's bids across the listed auctions. */
  protected readonly reservedInBids = computed(() =>
    Object.values(this.heldBids()).reduce((sum, amount) => sum + amount, 0),
  );
  protected readonly reservedInBidsText = computed(() =>
    formatCoinAmount(this.i18n, this.reservedInBids()),
  );

  protected readonly closingSoonCount = computed(() => {
    const now = this.now();
    return this.auctions().filter(a => {
      if (isAuctionClosed(a, now)) return false;
      const diff = (parseMarketDateTime(a.endsAt)?.getTime() ?? Number.NaN) - now;
      return diff > 0 && diff < 86_400_000;
    }).length;
  });

  protected readonly filtered = computed(() => {
    const s = this.scope();
    const m = this.mode();
    const query = this.search().trim().toLowerCase();
    const bids = this.ownBids();

    return this.auctions().filter(a => {
      if (s === 'MINE' && !bids[a.id]) return false;
      if (m !== 'ALL' && a.mode !== m) return false;
      if (query) {
        const lot = a.lot;
        const name = (lot?.name ?? lot?.templateId ?? '').toLowerCase();
        const desc = (lot?.description ?? '').toLowerCase();
        if (!name.includes(query) && !desc.includes(query)) return false;
      }
      return true;
    });
  });

  protected readonly shown = computed(() => {
    const now = this.now();
    const bids = this.ownBids();

    return [...this.filtered()].sort((a, b) => {
      const aClosed = isAuctionClosed(a, now);
      const bClosed = isAuctionClosed(b, now);

      // Closed auctions always go to the very end
      if (aClosed !== bClosed) {
        return aClosed ? 1 : -1;
      }

      const aHasBid = !!bids[a.id];
      const bHasBid = !!bids[b.id];

      // Auctions in which the student has placed a bid go to the beginning
      if (aHasBid !== bHasBid) {
        return aHasBid ? -1 : 1;
      }

      // Within the same group, sort alphabetically by lot name
      const cmp = lotNameOf(a).localeCompare(lotNameOf(b), undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp;

      const aEnds = parseMarketDateTime(a.endsAt)?.getTime() ?? 0;
      const bEnds = parseMarketDateTime(b.endsAt)?.getTime() ?? 0;
      return aEnds - bEnds;
    });
  });

  protected readonly maxPage = computed(() =>
    Math.max(0, Math.ceil(this.shown().length / this.pageSize) - 1),
  );

  protected readonly currentPage = computed(() => Math.min(this.page(), this.maxPage()));

  protected readonly pageAuctions = computed(() => {
    const start = this.currentPage() * this.pageSize;
    return this.shown().slice(start, start + this.pageSize);
  });

  /** Empty copy: the course has no auctions at all, or the filters hide the ones it has. */
  protected readonly emptyState = computed(() =>
    this.auctions().length === 0
      ? {
          title: 'marketplace.studentAuctions.emptyTitle',
          description: 'marketplace.studentAuctions.emptyHint',
        }
      : {
          title: 'marketplace.studentAuctions.noResults',
          description: 'marketplace.studentAuctions.noResultsHint',
        },
  );

  protected readonly scopeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    const allCount = this.auctions().length;
    const mineCount = this.myBidsCount();
    return [
      {
        value: 'ALL',
        label: `${this.i18n.t('marketplace.studentAuctions.scopes.ALL')} (${allCount})`,
      },
      {
        value: 'MINE',
        label: `${this.i18n.t('marketplace.studentAuctions.scopes.MINE')} (${mineCount})`,
      },
    ];
  });

  protected readonly modeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    const all = this.auctions();
    const visibleCount = all.filter(a => a.mode === 'VISIBLE').length;
    const blindCount = all.filter(a => a.mode === 'BLIND').length;
    return [
      {
        value: 'ALL',
        label: `${this.i18n.t('marketplace.studentAuctions.allModes')} (${all.length})`,
      },
      {
        value: 'VISIBLE',
        label: `${this.i18n.t('marketplace.studentAuctions.modes.VISIBLE')} (${visibleCount})`,
      },
      {
        value: 'BLIND',
        label: `${this.i18n.t('marketplace.studentAuctions.modes.BLIND')} (${blindCount})`,
      },
    ];
  });

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.pollSub?.unsubscribe();
    this.pollSub = null;
  }

  constructor() {
    this.toast.show(
      'info',
      this.i18n.t('marketplace.studentAuctions.reservedTitle'),
      this.i18n.t('marketplace.studentAuctions.reservedNote'),
      10_000,
    );

<<<<<<< HEAD
    const timer = setInterval(() => this.now.set(Date.now()), 5000);
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      clearInterval(timer);
      this.clearPollTimer();
    });
=======
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
>>>>>>> origin/develop

    // A reload (after each bid) keeps the bids on screen until their new answer arrives, so the
    // "my bids" count does not drop to 0 in between; no auctions (another course loading) clears them.
    effect(onCleanup => {
      const items = this.auctions();
      const cid = this.courseId();
      if (!cid || items.length === 0) {
        this.ownBids.set({});
        this.heldBids.set({});
        return;
      }

      const ids = items.map(a => a.id);
      const sub = this.auctionService.fetchOwnBids(cid, ids).subscribe({
        next: ({ bids, hasErrors }) => {
          const mapped: Record<string, number | undefined> = {};
          const held: Record<string, number> = {};
          for (const [id, bidRes] of Object.entries(bids)) {
            if (bidRes && PARTICIPATING_STATUSES.has(bidRes.status)) {
              mapped[id] = bidRes.amount;
            }
            if (bidRes && HELD_STATUSES.has(bidRes.status)) {
              held[id] = bidRes.amount;
            }
          }
          this.ownBids.set(mapped);
          this.heldBids.set(held);
          if (hasErrors) {
            this.toast.error(
              this.i18n.t('marketplace.studentAuctions.loadBidsPartialTitle'),
              this.i18n.t('marketplace.studentAuctions.loadBidsPartialDescription'),
            );
          }
        },
        error: () => {
          this.toast.error(
            this.i18n.t('marketplace.studentAuctions.loadBidsFailedTitle'),
            this.i18n.t('marketplace.studentAuctions.loadBidsFailedDescription'),
          );
        },
      });

      onCleanup(() => sub.unsubscribe());
    });
  }

  protected setScope(scope: string | undefined): void {
    this.scope.set(scope === 'MINE' ? 'MINE' : 'ALL');
    this.page.set(0);
  }

  protected setMode(mode: string | undefined): void {
    this.mode.set((mode as ModeFilter | undefined) ?? 'ALL');
    this.page.set(0);
  }

  protected setSearch(val: string): void {
    this.search.set(val);
    this.page.set(0);
  }

  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    writeViewPref(mode);
  }

  protected clearFilters(): void {
    this.scope.set('ALL');
    this.mode.set('ALL');
    this.search.set('');
    this.page.set(0);
  }

  protected retry(): void {
    this.auctionsResource.reload();
    this.headerData.reloadAccount();
  }
<<<<<<< HEAD

  protected placeBid(auction: StudentAuctionItem, amount: number): void {
    const cid = this.courseId();
    if (!cid || this.submittingId()) return;

    this.submittingId.set(auction.id);
    const idempotencyKey = this.bidKeys.get(auction.id) ?? crypto.randomUUID();
    this.bidKeys.set(auction.id, idempotencyKey);
    const request: AuctionBidRequest = {
      amount,
      idempotencyKey,
    };

    this.auctionService.placeBid(cid, auction.id, request).subscribe({
      next: res => {
        if (this.isDestroyed) return;

        if (res.status === 'CONFIRMED') {
          this.toast.success(
            this.i18n.t('marketplace.studentAuctions.bidSuccessTitle'),
            this.i18n.t('marketplace.studentAuctions.bidSuccessDetail', { amount }),
          );
          this.ownBids.update(current => ({ ...current, [auction.id]: amount }));
          this.heldBids.update(current => ({ ...current, [auction.id]: amount }));
          this.bidKeys.delete(auction.id);
          this.submittingId.set(null);
          this.headerData.reloadAccount();
          this.auctionsResource.reload();
          return;
        }

        if (res.status === 'REJECTED') {
          this.toast.error(
            this.i18n.t('marketplace.studentAuctions.bidErrorTitle'),
            this.i18n.t('marketplace.studentAuctions.bidErrorDetail'),
          );
          this.bidKeys.delete(auction.id);
          this.submittingId.set(null);
          this.headerData.reloadAccount();
          this.auctionsResource.reload();
          return;
        }

        // PENDING: notify that hold is processing and poll for confirmation
        this.toast.info(
          this.i18n.t('marketplace.studentAuctions.bidPendingTitle'),
          this.i18n.t('marketplace.studentAuctions.bidPendingDetail', { amount }),
        );

        let attempt = 0;
        const poll = (): void => {
          this.pollTimer = null;
          if (this.isDestroyed) return;

          this.pollSub = this.auctionService.getOwnBid(cid, auction.id).subscribe({
            next: bid => {
              this.pollSub = null;
              if (this.isDestroyed) return;

              if (bid && bid.amount >= amount && CONFIRMED_STATUSES.has(bid.status)) {
                this.toast.success(
                  this.i18n.t('marketplace.studentAuctions.bidSuccessTitle'),
                  this.i18n.t('marketplace.studentAuctions.bidSuccessDetail', {
                    amount: bid.amount,
                  }),
                );
                this.ownBids.update(current => ({ ...current, [auction.id]: bid.amount }));
                this.heldBids.update(current => ({ ...current, [auction.id]: bid.amount }));
                this.bidKeys.delete(auction.id);
                this.submittingId.set(null);
                this.headerData.reloadAccount();
                this.auctionsResource.reload();
              } else if (bid?.status === 'REJECTED') {
                this.toast.error(
                  this.i18n.t('marketplace.studentAuctions.bidErrorTitle'),
                  this.i18n.t('marketplace.studentAuctions.bidErrorDetail'),
                );
                this.bidKeys.delete(auction.id);
                this.submittingId.set(null);
                this.headerData.reloadAccount();
                this.auctionsResource.reload();
              } else if (attempt < BID_POLL_DELAYS.length) {
                const delay = BID_POLL_DELAYS[attempt];
                attempt++;
                this.pollTimer = setTimeout(poll, delay);
              } else {
                this.toast.info(
                  this.i18n.t('marketplace.studentAuctions.bidPendingHoldTitle'),
                  this.i18n.t('marketplace.studentAuctions.bidPendingHoldDetail'),
                );
                this.submittingId.set(null);
                this.headerData.reloadAccount();
                this.auctionsResource.reload();
              }
            },
            error: () => {
              this.pollSub = null;
              if (this.isDestroyed) return;

              this.toast.info(
                this.i18n.t('marketplace.studentAuctions.bidPendingHoldTitle'),
                this.i18n.t('marketplace.studentAuctions.bidPendingHoldDetail'),
              );
              this.submittingId.set(null);
              this.headerData.reloadAccount();
              this.auctionsResource.reload();
            },
          });
        };

        this.pollTimer = setTimeout(poll, BID_INITIAL_POLL_DELAY_MS);
      },
      error: () => {
        if (this.isDestroyed) return;
        this.toast.error(
          this.i18n.t('marketplace.studentAuctions.bidErrorTitle'),
          this.i18n.t('marketplace.studentAuctions.bidErrorDetail'),
        );
        this.submittingId.set(null);
      },
    });
  }

  protected withdrawBid(auction: StudentAuctionItem): void {
    const cid = this.courseId();
    if (!cid || this.submittingId()) return;

    this.submittingId.set(auction.id);
    this.auctionService.withdrawBid(cid, auction.id).subscribe({
      next: () => {
        this.toast.success(
          this.i18n.t('marketplace.studentAuctions.withdrawSuccessTitle'),
          this.i18n.t('marketplace.studentAuctions.withdrawSuccessDetail'),
        );
        this.ownBids.update(current => {
          const updated = { ...current };
          delete updated[auction.id];
          return updated;
        });
        this.heldBids.update(current => {
          const updated = { ...current };
          delete updated[auction.id];
          return updated;
        });
        this.submittingId.set(null);
        this.headerData.reloadAccount();
        this.auctionsResource.reload();
      },
      error: () => {
        this.toast.error(
          this.i18n.t('marketplace.studentAuctions.withdrawErrorTitle'),
          this.i18n.t('marketplace.studentAuctions.withdrawErrorDetail'),
        );
        this.submittingId.set(null);
      },
    });
  }
=======
>>>>>>> origin/develop
}
