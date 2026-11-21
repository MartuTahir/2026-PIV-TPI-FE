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
import { ActivatedRoute, Router, RouterLink, UrlTree } from '@angular/router';

import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericNavTabItem,
  GenericNavTabs,
  GenericPageHeader,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericStackedBar,
  GenericTitle,
  StackedBarSegment,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, SpringPagedModel } from '../../../../core/pagination';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { pollEvery } from '../../../../core/utils/poll-every';
import { StaffEconomyService } from '../../../accounting/data-access/staff-economy.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { SEARCH_DEBOUNCE_MS } from '../../../marketplace/data-access/catalog-paging';
import { ManageMarketFilterComponent } from '../../../marketplace/ui/manage-market-filter/manage-market-filter.component';
import { ManageMarketFrameComponent } from '../../../marketplace/ui/manage-market-frame/manage-market-frame.component';
import { casinoErrorText } from '../../data-access/casino-errors';
import { CasinoPeriod, periodQuery } from '../../data-access/casino-bank-period';
import { coinAmount, plainNumber } from '../../data-access/casino-room-display';
import {
  RoomBankState,
  RoomCommand,
  courseLiveText,
  roomBankState,
  shortRooms,
} from '../../data-access/casino-room-list';
import {
  CasinoBank,
  CasinoBankConfig,
  CasinoGame,
  CasinoRoom,
  CasinoRoomFilter,
  CasinoRoomStatus,
} from '../../data-access/casino.models';
import {
  CasinoService,
  casinoErrorKind,
  isBankNotConfigured,
} from '../../data-access/casino.service';
import {
  CasinoBankDrawerComponent,
  CasinoBankDrawerMode,
} from '../../ui/casino-bank-drawer/casino-bank-drawer.component';
import { CasinoBankSummaryComponent } from '../../ui/casino-bank-summary/casino-bank-summary.component';
import {
  CasinoLoadErrorComponent,
  CasinoLoadErrorKind,
} from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoRoomCardComponent } from '../../ui/casino-room-card/casino-room-card.component';

type RoomsPage = SpringPagedModel<CasinoRoom>;

/** The two sections of the staff page; the bank one is `?tab=bank` in the URL. */
export type CasinoRoomsTab = 'rooms' | 'bank';

const GAMES: readonly CasinoGame[] = ['ROULETTE', 'BLACKJACK', 'TRUCO'];
const STATUSES: readonly CasinoRoomStatus[] = ['PUBLISHED', 'DRAFT', 'PAUSED'];

/** tpi-market answers a longer term with 400 (`CasinoRoomListFilter.MAX_SEARCH_LENGTH`). */
const SEARCH_MAX_LENGTH = 100;
/** The empty state quotes at most this much of the term, as the chest list. */
const QUOTED_TERM_MAX_LENGTH = 40;
/** Who is playing in the course: a small read, so as often as the auctions. */
const LIVE_POLL_MS = 5_000;
/** The page of rooms is bigger: its per-room figures refresh less often. */
const ROOMS_POLL_MS = 30_000;

/** What the open confirmation asks about. */
interface PendingCommand {
  readonly room: CasinoRoom;
  readonly command: RoomCommand;
}

/**
 * The game rooms of one course.
 *
 * The staff (whoever manages the course market) gets two tabs. "Salas" has who is playing now, a
 * line with the state of the bank, a warning when the bank no longer covers a published room, and
 * the rooms with search, filters and the actions of each card. "Banca y resumen" has the bank and
 * the totals of the casino, where the bank is set up and topped up.
 *
 * A student reads the published rooms and sees no action.
 */
@Component({
  selector: 'app-casino-rooms-page',
  imports: [
    AnnouncePaginationDirective,
    CasinoBankDrawerComponent,
    CasinoBankSummaryComponent,
    CasinoLoadErrorComponent,
    CasinoRoomCardComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericNavTabs,
    GenericPageHeader,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericStackedBar,
    GenericTitle,
    ManageMarketFilterComponent,
    ManageMarketFrameComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './casino-rooms-page.component.html',
  styleUrls: ['../casino-pages.css', './casino-rooms-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly casino = inject(CasinoService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  /** A response may arrive after the person left the page: no focus work then. */
  private destroyed = false;

  private readonly searchField = viewChild<string, ElementRef<HTMLElement>>('searchField', {
    read: ElementRef,
  });

  /** Route param. */
  readonly courseId = input.required<string>();
  /** Query param: `bank` opens the "Banca y resumen" tab; anything else, the rooms. */
  readonly tab = input<string | undefined>();

  /** The same capability that opens the market management of a course. */
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));
  protected readonly activeTab = computed<CasinoRoomsTab>(() =>
    this.staff() && this.tab() === 'bank' ? 'bank' : 'rooms',
  );

  // Search and filters of the staff list, sent to the backend.
  /** The search as typed. */
  readonly searchQuery = signal('');
  /** The typed term without outer spaces, cut to what the server accepts. */
  private readonly searchTerm = computed(() =>
    this.searchQuery().trim().slice(0, SEARCH_MAX_LENGTH).trim(),
  );
  /** The term the server was asked for: the typed one once the person stops typing or presses Enter. */
  readonly appliedSearch = signal('');
  protected readonly searchMaxLength = SEARCH_MAX_LENGTH;
  protected readonly searchTruncated = computed(
    () => this.searchQuery().trim().length > SEARCH_MAX_LENGTH,
  );
  readonly gameFilter = signal<CasinoGame | 'ALL'>('ALL');
  readonly statusFilter = signal<CasinoRoomStatus | 'ALL'>('ALL');
  private readonly filter = computed((): CasinoRoomFilter => ({
    ...(this.appliedSearch() ? { search: this.appliedSearch() } : {}),
    ...(this.gameFilter() === 'ALL' ? {} : { game: this.gameFilter() as CasinoGame }),
    ...(this.statusFilter() === 'ALL' ? {} : { status: this.statusFilter() as CasinoRoomStatus }),
  }));

  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.cards;
  protected readonly pageSize = signal<number>(PAGE_SIZE.cards);
  /** Another search, filter or page size starts again from the first page, in the same request. */
  protected readonly pageIndex = linkedSignal<string, number>({
    source: () => `${JSON.stringify(this.filter())}|${this.pageSize()}`,
    computation: () => 0,
  });

  private readonly roomsResource = this.casino.rooms(
    () => this.courseId(),
    () => this.staff(),
    () => this.pageIndex(),
    () => this.pageSize(),
    () => this.filter(),
  );
  private readonly bankResource = this.casino.bank(() => this.staffCourse());
  private readonly liveResource = this.casino.live(() => this.staffCourse());

  // The bank tab: its reads wait until the tab is open.
  /** The period of the summary and the balance chart; this week, as the mockup opens. */
  readonly period = signal<CasinoPeriod>('week');
  /** Days and granularity of the period, in Argentina, taken when the period is picked. */
  private readonly periodQuery = computed(() => periodQuery(this.period(), new Date()));
  private readonly summaryResource = this.casino.summary(
    () => this.bankTabCourse(),
    () => this.periodQuery().range,
  );
  private readonly balanceResource = this.casino.balanceHistory(
    () => this.bankTabCourse(),
    () => this.periodQuery().range,
    () => this.periodQuery().granularity,
  );
  /** The students of the course, to name who won and lost the most; quiet, a name is optional. */
  private readonly rosterResource = inject(StaffEconomyService).rosterResource(() =>
    this.bankTabCourse(),
  );
  /** Only the students with a name: one without it reads as an unnamed student. */
  protected readonly studentNames = computed((): ReadonlyMap<string, string> => {
    const names = new Map<string, string>();
    for (const student of valueOr(this.rosterResource, undefined) ?? []) {
      if (student.name) names.set(student.userId, student.name);
    }
    return names;
  });
  protected readonly balancePoints = computed(() => valueOr(this.balanceResource, undefined));
  protected readonly balanceFailed = computed(() => !!this.balanceResource.error());
  // Only names the course in the header: the page works the same if it fails.
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  /** The last page that arrived, so changing the page keeps the cards instead of placeholders. */
  protected readonly roomsPage = linkedSignal<RoomsPage | undefined, RoomsPage | undefined>({
    source: () => valueOr(this.roomsResource, undefined),
    computation: (next, previous) => next ?? previous?.value,
  });
  protected readonly loading = computed(() => this.roomsResource.isLoading());
  protected readonly roomsError = computed(() => this.roomsResource.error());
  /**
   * What to say when the rooms error is final for the whole course: no access, or a 404, which on
   * the list means the course has no casino (the backend may not have it yet), never a lost room.
   */
  protected readonly denied = computed((): CasinoLoadErrorKind | undefined => {
    const error = this.roomsError();
    const kind = error ? casinoErrorKind(error) : 'generic';
    if (kind === 'generic') return undefined;
    return kind === 'notFound' ? 'unavailable' : kind;
  });

  protected readonly newRoomLink = computed(
    () => `/game-rooms/${encodeURIComponent(this.courseId())}/rooms/new`,
  );

  protected readonly tabItems = computed((): GenericNavTabItem[] => {
    this.i18n.lang();
    return (['rooms', 'bank'] as CasinoRoomsTab[]).map(id => {
      const link = this.tabLink(id);
      return {
        id,
        label: this.i18n.t(`casino.rooms.tabs.${id}`),
        icon: id === 'rooms' ? 'store' : 'coin',
        link,
        href: this.router.serializeUrl(link),
      };
    });
  });

  /** "Ver banca y resumen" of the bank line. */
  protected readonly bankTabLink = computed(() => this.tabLink('bank'));

  protected readonly bankOpen = signal(false);
  protected readonly bankMode = signal<CasinoBankDrawerMode>('config');
  protected readonly bankSaving = signal(false);
  protected readonly bankSaveError = signal('');

  protected readonly courseName = computed(() => {
    const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
    return cohort ? cohortDisplayName(cohort) : undefined;
  });

  /** "14 alumnos jugando ahora en 4 salas", once the first read arrived. */
  protected readonly liveText = computed(() => {
    this.i18n.lang();
    const live = valueOr(this.liveResource, undefined);
    return live ? courseLiveText(live, this.i18n) : null;
  });
  protected readonly someonePlaying = computed(
    () => (valueOr(this.liveResource, undefined)?.playersNow ?? 0) > 0,
  );

  protected readonly bank = computed(() => valueOr(this.bankResource, undefined));
  protected readonly bankMissing = computed(() => isBankNotConfigured(this.bankResource.error()));
  protected readonly bankError = computed(() => this.bankResource.error());

  /** The published rooms of the page whose round the available coins no longer cover. */
  protected readonly shortRooms = computed(() =>
    this.staff() ? shortRooms(this.roomsPage()?.content ?? [], this.bank()) : [],
  );

  protected readonly shortWarning = computed(() => {
    this.i18n.lang();
    const rooms = this.shortRooms();
    const bank = this.bank();
    if (rooms.length === 0 || !bank) return null;
    const names = rooms.map(room => `«${room.name}»`).join(', ');
    return this.i18n.t(`casino.rooms.shortWarning.${rooms.length === 1 ? 'one' : 'many'}`, {
      available: this.coins(bank.bankAvailable),
      rooms: names,
    });
  });

  protected readonly bankLineText = computed(() => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return '';
    return this.i18n.t('casino.rooms.bankLine.available', {
      available: plainNumber(this.i18n, bank.bankAvailable),
      budget: plainNumber(this.i18n, bank.bankBudget),
    });
  });

  /** Available and reserved against the budget (or the balance, when a top-up went past it). */
  protected readonly bankSegments = computed((): StackedBarSegment[] => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return [];
    return [
      {
        id: 'available',
        label: this.i18n.t('casino.bank.available'),
        value: Math.max(0, bank.bankAvailable),
        tone: this.shortRooms().length > 0 ? 'danger' : 'success',
      },
      {
        id: 'reserved',
        label: this.i18n.t('casino.bank.reserved'),
        value: Math.max(0, bank.bankReserved),
        tone: 'gold',
      },
    ];
  });
  protected readonly bankScale = computed(() => {
    const bank = this.bank();
    return bank ? Math.max(1, bank.bankBudget, bank.bankBalance) : 1;
  });

  protected readonly summary = computed(() => valueOr(this.summaryResource, undefined));
  protected readonly summaryFailed = computed(() => !!this.summaryResource.error());

  // Toolbar
  protected readonly activeFilters = computed(
    () => (this.gameFilter() === 'ALL' ? 0 : 1) + (this.statusFilter() === 'ALL' ? 0 : 1),
  );
  /** The search counts once it reached the server, so the empty state matches the results shown. */
  protected readonly hasFilters = computed(
    () => this.activeFilters() > 0 || this.appliedSearch() !== '',
  );
  protected readonly quotedSearch = computed(() => {
    const term = this.appliedSearch();
    return term.length > QUOTED_TERM_MAX_LENGTH
      ? `${term.slice(0, QUOTED_TERM_MAX_LENGTH).trimEnd()}…`
      : term;
  });
  protected readonly gameOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('casino.rooms.filters.all') },
      ...GAMES.map(game => ({
        value: game,
        label: this.i18n.t(`casino.game.${game.toLowerCase()}`),
      })),
    ];
  });
  protected readonly statusOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('casino.rooms.filters.all') },
      ...STATUSES.map(status => ({
        value: status,
        label: this.i18n.t(`casino.status.${status.toLowerCase()}`),
      })),
    ];
  });
  protected readonly countLabel = computed(() => {
    this.i18n.lang();
    const total = this.roomsPage()?.page.totalElements ?? 0;
    return total === 1
      ? this.i18n.t('casino.rooms.countOne')
      : this.i18n.t('casino.rooms.countMany', { count: plainNumber(this.i18n, total) });
  });

  // Commands of the cards
  /** The command whose confirmation is open. */
  protected readonly pending = signal<PendingCommand | null>(null);
  /** The command running: every card waits for it. */
  protected readonly running = signal<PendingCommand | null>(null);

  protected readonly confirmation = computed(() => {
    this.i18n.lang();
    const pending = this.pending();
    if (!pending) return null;
    const { room, command } = pending;
    const key = (part: string): string => this.i18n.t(`casino.actions.${command}${part}`);
    return {
      title:
        command === 'delete'
          ? this.i18n.t('casino.actions.deleteTitle', { name: room.name })
          : key('Title'),
      message: key('Message'),
      confirm: key('Confirm'),
      destructive: command !== 'publish',
    };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));

    // Like the chest list: the term goes after a pause, and clearing it applies at once.
    effect(onCleanup => {
      const next = this.searchTerm();
      if (next === untracked(() => this.appliedSearch())) return;
      if (next === '') {
        this.appliedSearch.set('');
        return;
      }
      const timer = setTimeout(() => this.appliedSearch.set(next), SEARCH_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });

    // A command can leave the requested page past the end (deleting the only room of the last
    // page, or publishing it under the Borrador filter): back to the last page that exists.
    effect(() => {
      if (this.roomsResource.isLoading() || this.roomsResource.error()) return;
      const response = valueOr(this.roomsResource, undefined);
      const current = untracked(() => this.pageIndex());
      if (!response || response.content.length > 0 || response.page.number !== current) return;
      const lastPage = Math.max(0, response.page.totalPages - 1);
      if (current > lastPage) this.pageIndex.set(lastPage);
    });

    // Who is playing changes by itself: the total and the figures of the cards refresh silently.
    pollEvery(() => this.liveResource.reload(), {
      intervalMs: LIVE_POLL_MS,
      isBusy: () => this.liveResource.isLoading(),
    });
    pollEvery(
      () => {
        if (this.staff()) this.roomsResource.reload();
      },
      { intervalMs: ROOMS_POLL_MS, isBusy: () => this.roomsResource.isLoading() },
    );
  }

  protected roomLink(room: CasinoRoom): string {
    return `/game-rooms/${encodeURIComponent(this.courseId())}/rooms/${room.roomId}`;
  }

  protected playRoomLink(room: CasinoRoom): string {
    return `${this.roomLink(room)}/play`;
  }

  protected bankStateOf(room: CasinoRoom): RoomBankState | null {
    return roomBankState(room, this.bank(), this.bankMissing());
  }

  protected openRoom(room: CasinoRoom, edit = false): void {
    const link = this.roomLink(room);
    void this.router.navigateByUrl(edit ? `${link}/edit` : link);
  }

  protected setPageSize(size: number): void {
    // The page goes back to the first one by itself: the page size is part of its source.
    this.pageSize.set(size);
  }

  /** Enter sends the term without waiting for the pause. */
  protected applySearchNow(): void {
    this.appliedSearch.set(this.searchTerm());
  }

  protected setGame(value: string): void {
    this.gameFilter.set(value as CasinoGame | 'ALL');
  }

  protected setStatus(value: string): void {
    this.statusFilter.set(value as CasinoRoomStatus | 'ALL');
  }

  /** Resets the filters of the popover and leaves the search as it is. */
  protected clearPanelFilters(): void {
    this.gameFilter.set('ALL');
    this.statusFilter.set('ALL');
  }

  /**
   * The empty state's button: the search and the filters. The button leaves with the empty state,
   * so focus goes to the search field, where the professor types the next term.
   */
  protected clearFilters(): void {
    this.searchQuery.set('');
    this.appliedSearch.set('');
    this.clearPanelFilters();
    afterNextRender(
      () => {
        if (!this.destroyed) this.searchField()?.nativeElement.querySelector('input')?.focus();
      },
      { injector: this.injector },
    );
  }

  protected reloadRooms(): void {
    this.roomsResource.reload();
  }

  protected reloadBank(): void {
    this.bankResource.reload();
  }

  protected reloadSummary(): void {
    this.summaryResource.reload();
    this.balanceResource.reload();
  }

  protected ask(pending: PendingCommand): void {
    if (this.running()) return;
    this.pending.set(pending);
  }

  protected closeConfirmation(): void {
    this.pending.set(null);
  }

  /** Runs the confirmed command: a toast tells how it went, and the list and the total refresh. */
  protected confirm(): void {
    const pending = this.pending();
    this.pending.set(null);
    if (!pending || this.running()) return;
    const course = this.courseId();
    const id = pending.room.roomId;
    const request: Observable<unknown> =
      pending.command === 'publish'
        ? this.casino.publishRoom(course, id)
        : pending.command === 'pause'
          ? this.casino.pauseRoom(course, id)
          : this.casino.deleteRoom(course, id);
    const done = { publish: 'published', pause: 'paused', delete: 'deleted' }[pending.command];
    this.running.set(pending);
    request.subscribe({
      next: () => {
        this.running.set(null);
        this.toast.success(this.i18n.t(`casino.actions.${done}`));
        this.roomsResource.reload();
        this.liveResource.reload();
      },
      error: (failure: unknown) => {
        this.running.set(null);
        // The request is quiet: this toast is the only notice of the failure.
        this.toast.error(casinoErrorText(this.i18n, failure));
      },
    });
  }

  protected openBank(mode: CasinoBankDrawerMode): void {
    this.bankMode.set(mode);
    this.bankSaveError.set('');
    this.bankOpen.set(true);
  }

  protected configureBank(config: CasinoBankConfig): void {
    this.saveBank(this.casino.configureBank(this.courseId(), config), 'casino.bank.saved');
  }

  protected topUpBank(amount: number): void {
    this.saveBank(this.casino.topUpBank(this.courseId(), amount), 'casino.bank.toppedUp');
  }

  private saveBank(request: Observable<CasinoBank>, doneKey: string): void {
    if (this.bankSaving()) return;
    this.bankSaving.set(true);
    this.bankSaveError.set('');
    request.subscribe({
      next: () => {
        this.bankSaving.set(false);
        this.bankOpen.set(false);
        this.toast.success(this.i18n.t(doneKey));
        this.bankResource.reload();
        // A top-up moves the balance: the chart of the open tab shows it.
        this.balanceResource.reload();
      },
      error: (failure: unknown) => {
        this.bankSaving.set(false);
        this.bankSaveError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  /** The same page with the given tab; the rooms one is the page without the parameter. */
  private tabLink(tab: CasinoRoomsTab): UrlTree {
    return this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: tab === 'bank' ? { tab: 'bank' } : {},
    });
  }

  /** The course for the staff-only reads; a student never asks for the bank or the totals. */
  private staffCourse(): string | undefined {
    return this.staff() ? this.courseId() : undefined;
  }

  /** The course for the reads of the bank tab, only while it is open. */
  private bankTabCourse(): string | undefined {
    return this.activeTab() === 'bank' ? this.staffCourse() : undefined;
  }

  private coins(value: number): string {
    return coinAmount(this.i18n, value);
  }
}
