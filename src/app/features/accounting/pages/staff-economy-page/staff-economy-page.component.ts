import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSkeleton,
  GenericCallout,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { RegionalFormatService } from '../../../../core/format';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CohortGradesService } from '../../../courses/data-access/cohort-grades.service';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import { isMarketForbidden } from '../../../marketplace/data-access/market-api-error';
import { publicationState } from '../../../marketplace/data-access/offer-publication';
import { ManageForbiddenStateComponent } from '../../../marketplace/ui/manage-forbidden-state';
import { generalErrorMessageKey, toAccountingLoadError } from '../../data-access/accounting-error';
import type { BackendHistoryPage } from '../../data-access/accounting-http/backend-accounting.dto';
import {
  draftFingerprint,
  keepsGrantId,
  needsFreshPolicy,
  skipReasonKey,
  toCoinGrantFailure,
  toCoinGrantRequest,
  type CoinAdjustmentDraft,
  type CoinAdjustmentMode,
  type CoinGrantFailure,
  type CoinGrantResponse,
} from '../../data-access/coin-adjustment';
import {
  ECONOMY_PERIODS,
  MAX_STUDENT_IDS,
  applyFilter,
  chestOrdersOf,
  chipOf,
  MOVEMENT_FILTER_NAMES,
  argentinaDay,
  economyWindow,
  joinStaffTransactions,
  matchingStudentIds,
  matchingStudents,
  periodDays,
  salesWindow,
  toStaffMovements,
  withoutIds,
  type BackendSale,
  type BackendStaffMovement,
  type EconomyPeriod,
  type FilteredMovement,
  type MovementFilter,
  type SalesWindow,
  type StaffMovement,
} from '../../data-access/staff-economy';
import { isOrderRef } from '../../data-access/movement-transactions';
import {
  StaffEconomyService,
  type StaffMovementsQuery,
} from '../../data-access/staff-economy.service';
import {
  CoinAdjustmentPanelComponent,
  type SkippedStudent,
} from '../../ui/coin-adjustment-panel/coin-adjustment-panel.component';
import {
  StaffEconomySummaryComponent,
  type CatalogFigures,
} from '../../ui/staff-economy-summary/staff-economy-summary.component';
import { StaffEconomyTotalsComponent } from '../../ui/staff-economy-totals/staff-economy-totals.component';
import {
  StaffMovementsTableComponent,
  type StaffMovementRow,
} from '../../ui/staff-movements-table/staff-movements-table.component';

type MovementsPage = BackendHistoryPage<BackendStaffMovement>;

/** Transactions per page, the standard of a list. */
const PAGE_SIZE = 10;
/** Wait after the last keystroke: the search asks the server, and typing a year emits partial dates. */
const DEBOUNCE_MS = 300;

/**
 * Last day of the whole course: today in Argentina, the clock of the screen. The "to" field shows
 * it instead of starting empty, and the window still takes every movement up to now.
 */
const courseLastDay = (): string => argentinaDay(new Date());

/**
 * Economy of a course for its teaching staff, read only: every movement of coins, lives and items
 * beside the figures of the period. The period of the header and the dates of the bar are one
 * window, which the table and the cards share. `courseId` is bound from the route.
 */
// ui-review: a table to compare and audit, not a collection to browse, so it has no cards view (standards, decision 8); and a page sets no width of its own (standards, section 1).
@Component({
  selector: 'app-staff-economy-page',
  imports: [
    AnnouncePaginationDirective,
    CoinAdjustmentPanelComponent,
    ErrorStateComponent,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDrawer,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    ManageForbiddenStateComponent,
    OverlayFocusDirective,
    StaffEconomySummaryComponent,
    StaffEconomyTotalsComponent,
    StaffMovementsTableComponent,
    TPipe,
  ],
  templateUrl: './staff-economy-page.component.html',
  styleUrl: './staff-economy-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffEconomyPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly economy = inject(StaffEconomyService);
  private readonly grades = inject(CohortGradesService);
  private readonly catalogService = inject(CatalogManageService);
  private readonly cohortContext = inject(CohortContextFacade);
  private readonly toast = inject(ToastService);
  private readonly format = inject(RegionalFormatService);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  protected readonly pageSize = PAGE_SIZE;

  private readonly canView = computed(() => this.permissions.can('viewCohortEconomy'));
  private readonly course = computed(() => (this.canView() ? this.courseId() : undefined));

  // --- Filters ---

  protected readonly period = signal<EconomyPeriod>('course');
  protected readonly fromDay = signal('');
  protected readonly toDay = signal(courseLastDay());
  protected readonly search = signal('');
  protected readonly filter = signal<MovementFilter>('all');

  /** Search and dates once typing has paused. */
  private readonly applied = signal(
    { search: '', from: this.fromDay(), to: this.toDay() },
    // Unchanged filters must not cancel and repeat what is being read.
    { equal: (a, b) => a.search === b.search && a.from === b.from && a.to === b.to },
  );

  protected readonly periodOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ECONOMY_PERIODS.map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.period.${value}`),
    }));
  });

  protected readonly filterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return MOVEMENT_FILTER_NAMES.map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.filter.${value}`),
    }));
  });

  /** Null when "from" is after "to": nothing is asked until it is fixed. */
  private readonly window = computed(() => economyWindow(this.applied().from, this.applied().to));

  protected readonly rangeError = computed(() =>
    this.window() ? '' : this.i18n.t('accounting.movements.range.invalid'),
  );

  /** The days of the whole course (no "from", "to" on today) are the start, not a filter. */
  protected readonly isFiltered = computed(
    () =>
      this.filter() !== 'all' ||
      this.search().trim() !== '' ||
      this.fromDay() !== '' ||
      this.toDay() !== courseLastDay(),
  );

  // --- Roster ---

  protected readonly roster = this.economy.rosterResource(this.course);
  protected readonly students = computed(() => valueOr(this.roster, undefined) ?? []);
  private readonly studentById = computed(
    () => new Map(this.students().map(student => [student.userId, student])),
  );

  /** Ids the search matched; unset without a search. */
  private readonly studentIds = computed(() =>
    matchingStudentIds(this.students(), this.applied().search),
  );

  /** A search has nobody to look for once the roster answered: no need to ask. */
  protected readonly nobodyMatched = computed(
    () => this.roster.hasValue() && this.studentIds()?.length === 0,
  );

  /** A search without a roster cannot run: the notice of the roster says so. */
  protected readonly searchUnavailable = computed(
    () => !!this.roster.error() && !!this.applied().search.trim(),
  );

  /** More students match than the endpoint takes, so the list leaves some of them out. */
  protected readonly searchCut = computed(
    () => matchingStudents(this.students(), this.applied().search).length > MAX_STUDENT_IDS,
  );

  // --- Movements ---

  private readonly listKey = computed(() =>
    JSON.stringify([this.window(), this.filter(), this.studentIds()]),
  );

  /** Zero-based page; back to the first one when a filter changes. */
  protected readonly page = linkedSignal<string, number>({
    source: this.listKey,
    computation: () => 0,
  });

  /**
   * What the table reads. Every movement of the period at once: the table joins the movements of
   * a transaction, so it cuts its own pages, all of the same size. The same query is not read
   * again when the roster or the language rebuild it.
   */
  private readonly query = computed<StaffMovementsQuery | undefined>(
    () => {
      const courseId = this.course();
      const window = this.window();
      const searching = !!this.applied().search.trim();
      if (!courseId || !window || this.nobodyMatched()) return undefined;
      // The search needs the roster to know which ids to ask for.
      if (searching && !this.roster.hasValue()) return undefined;
      return { courseId, window, filter: this.filter(), studentIds: this.studentIds() };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  protected readonly movements = this.economy.movementsResource(this.query);

  /** The last page read: a reload keeps it in place instead of blanking the table. */
  private readonly lastPage = linkedSignal<MovementsPage | undefined, MovementsPage | undefined>({
    source: () => valueOr(this.movements, undefined),
    computation: (value, previous) => value ?? previous?.value,
  });

  /** Every transaction of the period, one row each. */
  private readonly transactions = computed<StaffMovement[]>(() =>
    this.nobodyMatched()
      ? []
      : joinStaffTransactions(toStaffMovements(this.lastPage()?.content ?? [])),
  );

  /** The transactions the filter shows, with the amounts each one shows. */
  private readonly filtered = computed(() =>
    applyFilter(this.transactions(), this.filter(), this.chestOrders()),
  );

  protected readonly total = computed(() => this.filtered().length);

  /** Transactions the totals bar counts; null until the movements are first read, never a 0. */
  protected readonly totalsMovements = computed(() =>
    this.lastPage() || this.nobodyMatched() ? this.total() : null,
  );

  /** Movements the read left out: the period has more than it reads at once. */
  protected readonly truncatedAt = computed(() => {
    const read = this.lastPage();
    return read && read.content.length < read.totalElements ? read.content.length : null;
  });

  /** The page shown; the last one when a reload left fewer pages than the one open. */
  protected readonly shownPage = computed(() =>
    Math.min(this.page(), Math.max(Math.ceil(this.total() / PAGE_SIZE) - 1, 0)),
  );

  /** Transactions of the page shown. */
  private readonly ledger = computed(() => {
    const start = this.shownPage() * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });

  /** The purchases and chests tell each other apart with the sales: the list waits for them. */
  protected readonly loading = computed(
    () =>
      this.movements.isLoading() ||
      ((this.filter() === 'purchase' || this.filter() === 'chest') && this.sales.isLoading()),
  );
  protected readonly firstLoad = computed(
    () =>
      !this.nobodyMatched() &&
      !this.searchUnavailable() &&
      !this.lastPage() &&
      !this.movements.error() &&
      !!this.window(),
  );

  private readonly loadError = computed(() => {
    const error = this.movements.error();
    return error ? toAccountingLoadError(error) : null;
  });

  protected readonly errorDescription = computed(() => {
    const kind = this.loadError()?.kind;
    if (!kind) return '';
    return this.i18n.t(generalErrorMessageKey(kind) ?? 'accounting.movements.loadErrorDescription');
  });

  protected readonly forbidden = computed(
    () =>
      !this.canView() ||
      this.loadError()?.kind === 'forbidden' ||
      isMarketForbidden(this.catalog.error()),
  );

  // --- What other services say about the rows ---

  /** Days of the direct purchases of the period, read once from Mercado's sales. */
  private readonly salesQuery = computed<{ courseId: string; window: SalesWindow } | undefined>(
    () => {
      const courseId = this.course();
      const window = salesWindow(this.transactions());
      return courseId && window ? { courseId, window } : undefined;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  /** What each direct purchase of the period bought, and whether it was a chest. */
  private readonly sales = rxResource({
    params: this.salesQuery,
    stream: ({ params }) => this.economy.sales(params.courseId, params.window),
  });

  /**
   * The sales could not be read, and the filter depends on them: a chest that gave an item reads
   * as a purchase, so "Compras" may show it and "Cofres" may leave it out.
   */
  protected readonly salesFailed = computed(
    () => !!this.sales.error() && (this.filter() === 'purchase' || this.filter() === 'chest'),
  );

  /** The sales of the period by order; empty while they are read or when they failed. */
  private readonly salesByOrder = computed(
    () => valueOr(this.sales, undefined)?.byOrder ?? new Map<string, BackendSale>(),
  );

  /**
   * The period has more sales than a read takes, and the filter depends on them: the chests
   * among the rest read as purchases.
   */
  protected readonly salesCut = computed(
    () =>
      !!valueOr(this.sales, undefined)?.cut &&
      (this.filter() === 'purchase' || this.filter() === 'chest'),
  );

  /** Chest orders of the period: Accounting pays a chest as a purchase. */
  private readonly chestOrders = computed(() => chestOrdersOf(this.salesByOrder()));

  protected readonly rows = computed<StaffMovementRow[]>(() =>
    this.toRows(this.ledger(), this.salesByOrder(), this.chestOrders()),
  );

  // --- Every movement of one student, in the side panel ---

  /** The student whose whole history is open; null while the panel is closed. */
  protected readonly historyStudent = signal<{
    id: string;
    name: string;
    studentNumber: string | null;
  } | null>(null);

  /**
   * The whole course of the student, whatever the period and the filters of the page: the panel
   * answers "what did this student do", and leaves the table behind it as it was.
   */
  private readonly historyQuery = computed<StaffMovementsQuery | undefined>(
    () => {
      const courseId = this.course();
      const student = this.historyStudent();
      return courseId && student
        ? { courseId, window: {}, filter: 'all', studentIds: [student.id] }
        : undefined;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  protected readonly history = this.economy.movementsResource(this.historyQuery);

  private readonly historyRead = computed(() => valueOr(this.history, undefined));

  private readonly historyTransactions = computed<StaffMovement[]>(() =>
    joinStaffTransactions(toStaffMovements(this.historyRead()?.content ?? [])),
  );

  /** What the purchases of the student bought, and which ones were chests. */
  private readonly historySales = rxResource({
    params: computed<{ courseId: string; window: SalesWindow } | undefined>(
      () => {
        const courseId = this.course();
        const window = salesWindow(this.historyTransactions());
        return courseId && window ? { courseId, window } : undefined;
      },
      { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
    ),
    stream: ({ params }) => this.economy.sales(params.courseId, params.window),
  });
  private readonly historySalesByOrder = computed(
    () => valueOr(this.historySales, undefined)?.byOrder ?? new Map<string, BackendSale>(),
  );

  /** The sales could not be read: some chests of the student may read as purchases. */
  protected readonly historySalesFailed = computed(() => !!this.historySales.error());

  private readonly historyFiltered = computed(() =>
    applyFilter(this.historyTransactions(), 'all', chestOrdersOf(this.historySalesByOrder())),
  );

  protected readonly historyTotal = computed(() => this.historyFiltered().length);

  /** Movements the read left out: the student has more than a read takes. */
  protected readonly historyTruncatedAt = computed(() => {
    const read = this.historyRead();
    return read && read.content.length < read.totalElements ? read.content.length : null;
  });

  /** Zero-based page of the panel; back to the first one for another student. */
  protected readonly historyPage = linkedSignal<string | undefined, number>({
    source: () => this.historyStudent()?.id,
    computation: () => 0,
  });

  protected readonly historyShownPage = computed(() =>
    Math.min(this.historyPage(), Math.max(Math.ceil(this.historyTotal() / PAGE_SIZE) - 1, 0)),
  );

  protected readonly historyRows = computed<StaffMovementRow[]>(() => {
    const start = this.historyShownPage() * PAGE_SIZE;
    const sales = this.historySalesByOrder();
    return this.toRows(
      this.historyFiltered().slice(start, start + PAGE_SIZE),
      sales,
      chestOrdersOf(sales),
    );
  });

  /** The first read of a student: the skeleton, not the list of the one shown before. */
  protected readonly historyFirstLoad = computed(
    () => this.history.isLoading() && !this.historyRead(),
  );

  protected readonly historyErrorDescription = computed(() => {
    const error = this.history.error();
    if (!error) return '';
    const kind = toAccountingLoadError(error).kind;
    return this.i18n.t(generalErrorMessageKey(kind) ?? 'accounting.movements.loadErrorDescription');
  });

  protected readonly historySubtitle = computed(() => {
    const student = this.historyStudent();
    if (!student) return '';
    return student.studentNumber
      ? this.i18n.t('accounting.staffEconomy.history.subtitleWithNumber', {
          number: student.studentNumber,
        })
      : this.i18n.t('accounting.staffEconomy.history.subtitle');
  });

  /** Student of the open row, while their breakdown is not read yet. One call per student. */
  private readonly breakdownStudent = signal<string | null>(null);
  private readonly breakdown = this.grades.studentBreakdown(() => {
    const cohortId = this.course();
    const studentId = this.breakdownStudent();
    return cohortId && studentId ? { cohortId, studentId } : undefined;
  });
  private readonly readStudents = new Set<string>();

  /** Challenge title by attempt id in lower case, growing as students are opened. */
  protected readonly challengeTitles = signal<ReadonlyMap<string, string>>(new Map());

  // --- Who made a manual adjustment ---

  /** Only rows of a manual adjustment name a person: without one, nobody else is read. */
  private readonly namesPeople = computed(() =>
    [...this.transactions(), ...this.historyTransactions()].some(
      movement => !!movement.requestedBy,
    ),
  );

  /**
   * Every participant of the course, professors included. Someone who is not one (an admin
   * outside the cohort) reads as their role, and so does everybody when this read fails.
   */
  private readonly people = this.economy.rosterResource(
    () => (this.namesPeople() ? this.course() : undefined),
    null,
  );
  private readonly personById = computed(
    () =>
      new Map((valueOr(this.people, undefined) ?? []).map(person => [person.userId, person.name])),
  );

  // --- Credit adjustment, in its side panel ---

  /** An archived cohort takes no adjustment (the backend answers 409 anyway). */
  private readonly archived = computed(
    () => this.cohortContext.cohort()?.id === this.courseId() && this.cohortContext.isArchived(),
  );

  /**
   * What the person may adjust. Accounting decides who: the professor assigned to the cohort and
   * the admin get it, anyone else a 403, so the button simply does not show.
   */
  protected readonly policy = this.economy.coinGrantPolicyResource(() =>
    this.course() && !this.archived() ? this.course() : undefined,
  );
  protected readonly policyValue = computed(() => valueOr(this.policy, undefined));

  protected readonly canAdjust = computed(() => !!this.policyValue() && !this.archived());

  protected readonly adjustOpen = signal(false);
  protected readonly adjustMode = signal<CoinAdjustmentMode>('credit');
  /** Students the panel opens with: the one of a history, or nobody. */
  protected readonly adjustPreselected = signal<readonly string[]>([]);

  /** The draft waiting for the person to confirm it; null while nothing is asked. */
  protected readonly pendingDraft = signal<CoinAdjustmentDraft | null>(null);

  /**
   * Grant id of the last draft confirmed, and what it asked. A retry of the same draft reuses it
   * (a timeout, a 503, a second click), so Accounting never applies it twice; another draft gets
   * a new one.
   */
  private grant: { id: string; fingerprint: string } | null = null;

  protected readonly grantBusy = signal(false);
  protected readonly grantFailure = signal<CoinGrantFailure | null>(null);
  protected readonly grantSkipped = signal<readonly SkippedStudent[]>([]);

  protected readonly confirmMode = computed(() => this.pendingDraft()?.mode ?? 'credit');

  protected readonly confirmMessage = computed(() => {
    const draft = this.pendingDraft();
    if (!draft) return '';
    const count = draft.recipients.studentIds.length;
    return this.i18n.t(`accounting.coinAdjustment.confirm.message.${draft.mode}`, {
      amount: this.money(draft.amount),
      count,
      total: this.money(draft.amount * count),
      // "Otro motivo" reads as what was written: that is what the student gets.
      reason: draft.concept.requiresReason ? (draft.reason ?? '') : draft.concept.label,
    });
  });

  /** The panel stays while a grant is in flight: it closes once it has the answer. */
  protected readonly canCloseAdjust = (): boolean => !this.grantBusy();

  // --- Cards ---

  protected readonly summary = this.economy.summaryResource(() => {
    const courseId = this.course();
    const window = this.window();
    return courseId && window ? { courseId, window } : undefined;
  });
  protected readonly summaryValue = computed(() => valueOr(this.summary, undefined));
  /** Coins of the period from the summary, never added up from the rows: those may be cut. */
  protected readonly totalsEarned = computed(() => this.summaryValue()?.coins.earned ?? null);
  protected readonly totalsSpent = computed(() => this.summaryValue()?.coins.spent ?? null);

  protected readonly catalog = this.catalogService.catalogResource(this.course);
  protected readonly catalogFailed = computed(
    () => !!this.catalog.error() && !isMarketForbidden(this.catalog.error()),
  );
  /** Sales of the store since it opened: the coins Mercado really charged, whatever the prices now. */
  protected readonly storeSales = this.economy.storeSalesResource(this.course);

  /** The offers of today and what they sold, read from Mercado. */
  protected readonly catalogFigures = computed<CatalogFigures | undefined>(() => {
    const raw = valueOr(this.catalog, undefined);
    if (!raw) return undefined;
    const now = new Date();
    const offers = raw.map(mapOffer);
    return {
      offers: offers.length,
      active: offers.filter(offer => publicationState(offer, now) === 'ACTIVE').length,
      unitsSold: offers.reduce((sum, offer) => sum + (offer.unitsSold || 0), 0),
      // Without the answer of Mercado it reads as a dash: it is never estimated.
      coinsSpent: valueOr(this.storeSales, undefined)?.totalCoinsSpent ?? null,
    };
  });

  private readonly main = viewChild<ElementRef<HTMLElement>>('main');

  constructor() {
    effect(onCleanup => {
      const next = { search: this.search(), from: this.fromDay(), to: this.toDay() };
      const timer = setTimeout(() => this.applied.set(next), DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      const breakdown = valueOr(this.breakdown, undefined);
      if (!breakdown) return;
      this.readStudents.add(breakdown.studentId);
      untracked(() => {
        const titles = new Map(this.challengeTitles());
        for (const challenge of breakdown.challenges) {
          const title = withoutIds(challenge.title);
          for (const attempt of challenge.attempts) {
            if (title) titles.set(attempt.attemptId.toLowerCase(), title);
          }
        }
        this.challengeTitles.set(titles);
      });
    });
  }

  protected pickPeriod(value: string): void {
    const period = ECONOMY_PERIODS.find(candidate => candidate === value);
    if (!period) return;
    this.period.set(period);
    if (period === 'custom') return;
    const { from, to } = periodDays(period);
    this.fromDay.set(from);
    // The whole course has no "to" of its own: the field shows today, which covers it all.
    this.toDay.set(period === 'course' ? courseLastDay() : to);
  }

  /** Typing a day leaves the preset behind. */
  protected pickDay(bound: 'from' | 'to', day: string): void {
    (bound === 'from' ? this.fromDay : this.toDay).set(day);
    this.period.set('custom');
  }

  protected pickFilter(value: string): void {
    const filter = MOVEMENT_FILTER_NAMES.find(candidate => candidate === value);
    if (filter) this.filter.set(filter);
  }

  /** A link of a card narrows the table and takes the reader to it. */
  protected pickFromCard(filter: MovementFilter): void {
    this.filter.set(filter);
    this.main()?.nativeElement.scrollIntoView({ block: 'start' });
  }

  protected clearFilters(): void {
    this.filter.set('all');
    this.search.set('');
    this.pickPeriod('course');
  }

  protected onOpened(movement: StaffMovementRow | null): void {
    // A row without a challenge leaves the read in flight alone: it may be the one the panel asked.
    if (movement?.attemptId && !this.readStudents.has(movement.studentId)) {
      this.breakdownStudent.set(movement.studentId);
    }
  }

  /** Opens the side panel with every movement of the student of a row. */
  protected openHistory(movement: StaffMovementRow): void {
    this.historyStudent.set({
      id: movement.studentId,
      name: movement.student,
      studentNumber: movement.studentNumber,
    });
    // Their challenges name the rows of the panel: read them now, not when a row opens.
    if (!this.readStudents.has(movement.studentId)) {
      this.breakdownStudent.set(movement.studentId);
    }
  }

  protected closeHistory(): void {
    this.historyStudent.set(null);
  }

  protected reloadHistory(): void {
    this.history.reload();
    this.historySales.reload();
  }

  protected reloadSales(): void {
    this.sales.reload();
  }

  protected reload(): void {
    this.movements.reload();
    this.summary.reload();
    this.catalog.reload();
    this.storeSales.reload();
  }

  protected openAdjust(preselected: readonly string[] = []): void {
    // Every opening is a new adjustment: it starts empty and never reuses a past grant id.
    this.grant = null;
    this.grantFailure.set(null);
    this.grantSkipped.set([]);
    this.adjustMode.set('credit');
    this.adjustPreselected.set(preselected);
    this.adjustOpen.set(true);
  }

  /**
   * From the history of one student to the adjustment, with that student already picked. The
   * history closes: one side panel at a time.
   */
  protected adjustHistoryStudent(): void {
    const student = this.historyStudent();
    if (!student) return;
    this.closeHistory();
    this.openAdjust([student.id]);
  }

  protected closeAdjust(): void {
    if (this.grantBusy()) return;
    this.adjustOpen.set(false);
    this.pendingDraft.set(null);
  }

  /** The panel asks to send: confirm first, with the summary of what goes out. */
  protected askConfirm(draft: CoinAdjustmentDraft): void {
    if (this.grantBusy()) return;
    this.pendingDraft.set(draft);
  }

  protected cancelConfirm(): void {
    this.pendingDraft.set(null);
  }

  /** Sends the confirmed draft, with the grant id of the same draft when it is a retry. */
  protected confirmGrant(): void {
    const draft = this.pendingDraft();
    const courseId = this.course();
    this.pendingDraft.set(null);
    if (!draft || !courseId || this.grantBusy()) return;

    const fingerprint = draftFingerprint(courseId, draft);
    if (this.grant?.fingerprint !== fingerprint) {
      this.grant = { id: crypto.randomUUID(), fingerprint };
    }
    const grantId = this.grant.id;

    this.grantBusy.set(true);
    this.grantFailure.set(null);
    this.grantSkipped.set([]);
    this.economy
      .grantCoins(courseId, toCoinGrantRequest(grantId, draft))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => this.onGranted(response),
        error: (error: unknown) => this.onGrantFailed(toCoinGrantFailure(error)),
      });
  }

  private onGranted(response: CoinGrantResponse): void {
    this.grantBusy.set(false);
    this.movements.reload();
    this.summary.reload();
    if (this.historyStudent()) this.reloadHistory();

    if (response.appliedCount > 0) {
      const mode = response.operation === 'DEBIT' ? 'debit' : 'credit';
      this.toast.success(
        this.i18n.t(`accounting.coinAdjustment.success.${mode}`, {
          amount: this.money(response.amount),
          count: response.appliedCount,
        }),
      );
    }
    if (!response.skippedCount && response.appliedCount > 0) {
      this.adjustOpen.set(false);
      return;
    }
    // Some students were left out: not an error, the rest got it. The panel says who and why.
    const students = new Map(this.students().map(student => [student.userId, student]));
    this.grantSkipped.set(
      response.skipped.map(skipped => ({
        id: skipped.studentId,
        name:
          students.get(skipped.studentId)?.name ??
          this.i18n.t('accounting.staffEconomy.unknownStudent'),
        reasonKey: skipReasonKey(skipped.reason),
      })),
    );
    if (!response.appliedCount) this.grantFailure.set({ kind: 'noEligible' });
  }

  private onGrantFailed(failure: CoinGrantFailure): void {
    this.grantBusy.set(false);
    // A reused id with other data is a bug of ours: the next confirmation gets a new one.
    if (!keepsGrantId(failure)) this.grant = null;
    // The admin may have lowered the cap or turned something off: the form follows the new policy.
    if (needsFreshPolicy(failure)) this.policy.reload();
    if (failure.kind === 'forbidden') {
      // error-toast-exempt: the panel closes on a 403, so the toast is the only place left to say it.
      this.toast.error(this.i18n.t('accounting.coinAdjustment.errors.forbidden'));
      this.adjustOpen.set(false);
      return;
    }
    this.grantFailure.set(failure);
  }

  /** Coins with two decimals, as the screen writes them. */
  private money(value: number): string {
    return this.format.number(value, '1.2-2');
  }

  /** The rows of some transactions, with who made them and what they are called. */
  private toRows(
    ledger: readonly FilteredMovement[],
    sales: ReadonlyMap<string, BackendSale>,
    chests: ReadonlySet<string>,
  ): StaffMovementRow[] {
    this.i18n.lang();
    const students = this.studentById();
    const people = this.personById();
    return ledger.map(({ movement, amounts }) => {
      const student = students.get(movement.studentId);
      const sale = sales.get(movement.orderRef?.toLowerCase() ?? '') ?? null;
      return {
        ...movement,
        student: student?.name ?? this.i18n.t('accounting.staffEconomy.unknownStudent'),
        studentNumber: student?.studentNumber ?? null,
        sale,
        requester: movement.requestedBy ? (people.get(movement.requestedBy) ?? null) : null,
        chip: chipOf(movement, chests),
        amounts,
        title: this.legsTitle(movement) ?? this.saleTitle(sale) ?? this.ownTitle(movement),
      };
    });
  }

  /**
   * Title of a joined transaction, from what it gave: "Escudo ×2" for the items, or the title of
   * the life it bought. Null when the movement moved one ledger only.
   */
  private legsTitle(movement: StaffMovement): string | null {
    // A challenge or a reversal keeps its own title: only a purchase is named after what it gave.
    if (!isOrderRef(movement.transactionRef)) return null;
    const legs = movement.legs ?? [];
    const items = legs.flatMap(leg =>
      leg.resource === 'items' && leg.itemName
        ? [
            this.i18n.t('accounting.staffEconomy.purchaseTitle', {
              item: leg.itemName,
              units: leg.amount ?? 1,
            }),
          ]
        : [],
    );
    if (items.length) return items.join(', ');
    const life = legs.find(leg => leg.resource === 'lives');
    return life ? this.ownTitle(life) : null;
  }

  /** Title of a direct purchase from what Mercado says it sold; null until it answers. */
  private saleTitle(sale: BackendSale | null): string | null {
    return sale?.itemName
      ? this.i18n.t('accounting.staffEconomy.purchaseTitle', {
          item: sale.itemName,
          units: sale.units,
        })
      : null;
  }

  private ownTitle(movement: StaffMovement): string {
    return this.i18n.t(movement.titleKey, { item: movement.itemName ?? '' });
  }
}
