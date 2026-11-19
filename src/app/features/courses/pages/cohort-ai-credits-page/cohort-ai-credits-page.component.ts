import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTabs,
  type GenericTabItem,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { AppDateTimePipe, RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CourseBudgetManagerComponent } from '../../../admin/slices/17-ai-consumption/pages/course-budget-manager/course-budget-manager.component';
import { CourseCreditEconomyAdminComponent } from '../../../admin/slices/17-ai-consumption/pages/course-credit-economy-admin/course-credit-economy-admin.component';
import { cohortStatusAndDates } from '../../../admin/slices/16-teacher-panel/data-access/teacher-panel.view';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  type CourseAiLeaveConfirmable,
  CourseAiUnsavedChangesRegistry,
} from '../../data-access/course-ai-unsaved-changes.guard';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { LoggerService } from '../../../../core/logger/logger.service';
import type {
  CourseCreditQuery,
  ProfessorCreditSummary,
} from '../../data-access/course-ai-credit.models';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  formatCreditDecimal,
  hasCreditValue,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CourseCreditFinances } from '../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import {
  CreditEconomyV2Service,
  type CreditMarketPoolsScope,
} from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import {
  type CreditMarketPoolDetail,
  MARKET_POOLS_PAGE_SIZE,
  creditMarketPoolDetailOf,
} from '../../../../shared/ai-credits/data-access/credit-market-pool.models';
import { CreditAmountComponent } from '../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';
import {
  CreditMarketPoolsComponent,
  type CreditMarketPoolsPage,
} from '../../../../shared/ai-credits/ui/credit-market-pools/credit-market-pools.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  searchableCreditName,
  maintainCourseCreditPage,
  compareCreditDecimal,
  courseCreditStudentAlert,
  createCourseCreditContext,
  loadAllCourseCreditStudents,
  sameCreditQuery,
  COURSE_CREDITS_POLL_MS,
} from '../../data-access/course-ai-credit-context';
import { pollEvery } from '../../../../core/utils/poll-every';
import { CourseAiCreditCursorStore } from '../../data-access/course-ai-credit-cursor.store';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { isParticipantActive } from '../../data-access/cohort-groups.models';
import { getParticipantDisplayName } from '../../data-access/cohort-participant.models';
import { CourseAiSectionNavComponent } from '../../ui/course-ai-section-nav/course-ai-section-nav.component';
import { CourseAiHeaderComponent } from '../../ui/course-ai-header/course-ai-header.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CourseCreditAdministrationComponent } from '../course-credit-administration/course-credit-administration.component';
import { CourseCreditFundingComponent } from '../course-credit-funding/course-credit-funding.component';

type CreditField = 'allocated' | 'consumed' | 'available';

/** Sections of the course credits page. */
export type CreditTab = 'balances' | 'distribution' | 'institutional' | 'contributions';
const CREDIT_TABS: readonly CreditTab[] = [
  'balances',
  'distribution',
  'institutional',
  'contributions',
];

/**
 * The tab a link opens (`?tab=`), or the balances. A student chosen on their detail
 * (`?student=`) opens the distribution, where they receive credits.
 *
 * @param requested the `tab` query parameter, if any.
 * @returns the tab to start on.
 */
export function initialTab(requested: string | null): CreditTab {
  return CREDIT_TABS.includes(requested as CreditTab) ? (requested as CreditTab) : 'balances';
}
/** Sortable credit columns and the exact backend amount each one orders by. */
const CREDIT_SORT_FIELDS: Readonly<Record<string, CreditField>> = {
  allocatedRank: 'allocated',
  consumedRank: 'consumed',
  availableRank: 'available',
};
type CreditSortKey = 'name' | 'allocatedRank' | 'consumedRank' | 'availableRank';
interface CreditStudent {
  id: string;
  name: string;
  /** Exact amounts for ordering; null when the student has no credit records. */
  values: Record<CreditField, string> | null;
  allocated: string;
  consumed: string;
  available: string;
  alert: string;
}

/** Course credit balances and administration; USD spending belongs to Consumption. */
@Component({
  selector: 'app-cohort-ai-credits-page',
  imports: [
    AppDateTimePipe,
    RouterLink,
    TPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTabs,
    ErrorStateComponent,
    CourseTabHeaderComponent,
    CourseAiSectionNavComponent,
    CourseAiHeaderComponent,
    CreditAmountComponent,
    HelpHintComponent,
    CourseCreditAdministrationComponent,
    CourseCreditFundingComponent,
    CreditMarketPoolsComponent,
    CourseBudgetManagerComponent,
    CourseCreditEconomyAdminComponent,
    GenericConfirmModal,
  ],
  providers: [CourseAiCreditCursorStore],
  templateUrl: './cohort-ai-credits-page.component.html',
  styleUrl: './cohort-ai-credits-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiCreditsPageComponent implements CourseAiLeaveConfirmable {
  readonly i18n = inject(I18nPort);
  /** Approved help beside the credit concepts. */
  protected readonly help = COURSES_HELP_TOPICS;
  readonly context = createCourseCreditContext();
  readonly cursor = inject(CourseAiCreditCursorStore);
  private readonly service = inject(CourseAiCreditsService);
  private readonly permissions = inject(PermissionsService);
  private readonly facade = inject(CohortContextFacade);
  private readonly format = inject(RegionalFormatService);
  private readonly leaveRegistry = inject(CourseAiUnsavedChangesRegistry);
  readonly search = signal('');
  private readonly table = viewChild<GenericTable>('creditsTable');
  protected readonly administration = viewChild(CourseCreditAdministrationComponent);
  private readonly funding = viewChild(CourseCreditFundingComponent);
  private readonly budgetManager = viewChild(CourseBudgetManagerComponent);
  private readonly economyAdmin = viewChild(CourseCreditEconomyAdminComponent);
  /**
   * The course budget is written by `manageCourseAiBudget` alone, from here as from the
   * Backoffice: the cohort's write membership (which an ADMIN does not have) plays no part.
   */
  readonly canManageBudget = computed(() => this.permissions.can('manageCourseAiBudget'));
  /**
   * Who administers the credit economy V2 (ADMIN, `llm.budget-admin.write`) sees its panel here,
   * as in the Backoffice, instead of the teacher's own contribution block.
   */
  readonly canManageEconomy = computed(() => this.permissions.can('manageCourseCreditEconomy'));
  /**
   * Sections of the page. They switch panels without leaving the page, and every panel stays
   * mounted (only hidden), so a draft, a held command or its idempotency key survives a switch.
   */
  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const ids: CreditTab[] = ['balances', 'distribution', 'institutional'];
    if (!this.canManageEconomy()) ids.push('contributions');
    return ids.map(id => ({ id, label: this.i18n.t('courseAiCredits.tabs.' + id) }));
  });
  readonly activeTab = signal<CreditTab>(
    initialTab(inject(ActivatedRoute).snapshot?.queryParamMap?.get('tab') ?? null),
  );
  /** The tab id the kit reports, kept only when it is one of this page's tabs. */
  selectTab(id: string): void {
    if (this.tabs().some(tab => tab.id === id)) this.activeTab.set(id as CreditTab);
  }
  /** The course as the budget confirmation names it, from the cohort this layout loaded. */
  readonly courseLabel = computed(() => {
    this.i18n.lang();
    const cohort = this.facade.cohort();
    if (!cohort?.courseBaseName || cohort.id !== this.context.cohortId()) return '';
    const context = cohortStatusAndDates(cohort, this.i18n.locale(), this.i18n, this.format);
    return `${cohort.courseBaseName} · ${context}`;
  });
  /**
   * The cohort reads MANAGED, from whichever V2 block this person sees. Then the V1 "available"
   * of the students is the accounting balance, which may hold frozen or restricted credits.
   */
  readonly economyManaged = computed(
    () => this.economyAdmin()?.managed() ?? this.funding()?.managed() ?? false,
  );
  /** MANAGED with an approved teacher contribution: the total is managed by contributions. */
  readonly economyTeacherFunded = computed(() => this.economyAdmin()?.teacherFunded() ?? false);
  /**
   * The cohort position the V2 block on screen already read (ADMIN panel or teacher block), so
   * the Market pools section adds no read of its own. Null while there is none: V2 off, a cohort
   * without economy, a denial or a failure, and then the section is not shown.
   */
  readonly cohortFinances = computed<CourseCreditFinances | null>(() => {
    const economy = this.economyAdmin()?.economy ?? this.funding()?.economy;
    return economy?.hasValue() ? (economy.value()?.finances ?? null) : null;
  });
  /** The Market pools section is shown: a MANAGED cohort whose V2 position was read. */
  readonly marketPoolsVisible = computed(() => this.economyManaged() && !!this.cohortFinances());
  /** Page of the Market pools on display; another cohort starts again at the first one. */
  readonly marketPoolsPage = signal<CreditMarketPoolsPage>({
    offset: 0,
    limit: MARKET_POOLS_PAGE_SIZE,
  });
  /**
   * The pools are read only while their section is shown, for the cohort of the route: the
   * service scopes them to it and to the organization, and answers 404 for another one.
   */
  private readonly marketPoolsScope = computed<CreditMarketPoolsScope | undefined>(() => {
    const cohortId = this.context.query()?.cohortId;
    return cohortId && this.marketPoolsVisible()
      ? { cohortId, ...this.marketPoolsPage() }
      : undefined;
  });
  readonly marketPools = inject(CreditEconomyV2Service).marketPoolsResource(this.marketPoolsScope);
  /**
   * Per-pool detail of the Market section (`GET /market/pools`, PROPOSED in tpi-llm#506). A
   * deployed llm-service without that read, the Market flag off or an answer of another shape
   * leave it pending: the cohort figures still show and V1 keeps working.
   */
  private readonly marketPoolRead = computed<CreditMarketPoolDetail>(() =>
    this.marketPoolsScope()
      ? creditMarketPoolDetailOf({
          value: this.marketPools.hasValue() ? this.marketPools.value() : undefined,
          error: this.marketPools.error(),
          loading: this.marketPools.isLoading(),
        })
      : { kind: 'pending' },
  );
  /**
   * The detail on display. While another page of the same cohort loads, the last page shown stays
   * (table, pager and keyboard focus), instead of a skeleton that would take the focus away.
   */
  readonly marketPoolDetail = linkedSignal<
    { cohortId: string | undefined; detail: CreditMarketPoolDetail },
    CreditMarketPoolDetail
  >({
    source: () => ({ cohortId: this.marketPoolsScope()?.cohortId, detail: this.marketPoolRead() }),
    computation: (read, previous) =>
      read.detail.kind === 'loading' &&
      previous?.value.kind === 'ready' &&
      previous.source.cohortId === read.cohortId
        ? previous.value
        : read.detail,
  });
  /** Typed values of the credit forms are about to be dropped by leaving: asks first. */
  readonly discardOpen = signal(false);
  private leaveDecision: ((allow: boolean) => void) | null = null;
  /**
   * Student chosen on their detail to receive credits (`?student=`): read once, and chosen as soon
   * as the administration can take them.
   */
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService);
  private destroyed = false;
  private readonly destroyRef = inject(DestroyRef);
  private readonly requestedStudent = signal(
    this.route.snapshot?.queryParamMap?.get('student') ?? null,
  );
  readonly roster = inject(CourseAiConsumptionService).studentsRosterResource(
    () => this.context.query()?.cohortId,
  );
  /** Course roster with display names; empty when the Courses read failed. */
  private readonly rosterStudents = computed(() => {
    if (this.roster.error()) return [];
    return (this.roster.value()?.students ?? [])
      .map(student => ({ id: student.userId, name: getParticipantDisplayName(student) }))
      .filter(student => student.name !== '—');
  });
  readonly allocationStudents = computed(() =>
    this.roster.error()
      ? []
      : (this.roster.value()?.students ?? [])
          .filter(isParticipantActive)
          .map(student => ({ id: student.userId, name: getParticipantDisplayName(student) })),
  );
  readonly names = computed<Record<string, string>>(() =>
    Object.fromEntries(this.rosterStudents().map(student => [student.id, student.name])),
  );
  readonly rosterIncomplete = computed(
    () => !this.roster.error() && this.roster.value()?.complete !== true,
  );
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);
  readonly canRetry = canRetryCourseCredits;
  /** Main indicators; reserved credits are secondary detail (held, not consumed). */
  readonly balanceKeys = ['allocated', 'consumed', 'available'] as const;
  readonly pool = this.service.poolResource(this.context.query);
  readonly poolReady = computed(() => {
    const pool = this.pool.value();
    return (
      !this.pool.error() &&
      !this.pool.isLoading() &&
      pool?.configured === true &&
      pool.courseCohortId === this.context.query()?.cohortId &&
      pool.unit === 'CREDITS' &&
      pool.policyVersion === 'CREDITS_V1' &&
      typeof pool.distributableCredits === 'string' &&
      /^[0-9]+$/.test(pool.distributableCredits) &&
      !!pool.total &&
      /^-?[0-9]+$/.test(pool.total.credits)
    );
  });
  readonly summary = this.service.summaryResource(this.context.query);
  private readonly retained = signal<
    { query: CourseCreditQuery; data: ProfessorCreditSummary } | undefined
  >(undefined);
  /** Last summary of this query: it stays during a refresh or a temporary failure, not a denial. */
  readonly displayed = computed(() => {
    const query = this.context.query();
    if (!query || !canRetryCourseCredits(this.summary.error())) return undefined;
    const retained = this.retained();
    return retained && sameCreditQuery(retained.query, query) ? retained.data : undefined;
  });
  readonly hasDebt = computed(() => {
    const balance = this.displayed()?.financial.balance;
    return (
      !!balance &&
      (hasCreditValue(balance.debt.exactCredits) ||
        hasCreditValue(balance.commitmentShortfall.exactCredits))
    );
  });
  readonly studentsCurrent = computed(() => this.cursor.isStudentsQuery(this.context.query()));
  /** Every page is read before the table is shown, so search, order and pages cover everyone. */
  readonly allLoaded = computed(
    () =>
      this.studentsCurrent() &&
      this.cursor.studentsAsOf() !== null &&
      this.cursor.studentsNextCursor() === null,
  );
  private readonly loadedStudents = computed(() =>
    this.studentsCurrent() ? this.cursor.studentItems() : [],
  );
  readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;
  readonly page = signal(0);
  readonly sort = signal<{ key: CreditSortKey; direction: 'asc' | 'desc' }>({
    key: 'name',
    direction: 'asc',
  });
  /**
   * Students with credit records, plus roster students without any (shown as "no records", never
   * as zero). Rows are keyed by student id, so nobody is listed twice.
   */
  private readonly allRows = computed<CreditStudent[]>(() => {
    const locale = this.i18n.locale();
    const rows = this.loadedStudents().map((student): CreditStudent => ({
      id: student.studentId,
      name: this.names()[student.studentId] ?? this.i18n.t('courseAiCredits.students.unknownName'),
      values: {
        allocated: student.balance.allocated.exactCredits,
        consumed: student.balance.consumed.exactCredits,
        available: student.balance.available.exactCredits,
      },
      allocated: formatCreditDecimal(student.balance.allocated.credits, locale),
      consumed: formatCreditDecimal(student.balance.consumed.credits, locale),
      available: formatCreditDecimal(student.balance.available.credits, locale),
      alert: courseCreditStudentAlert(student, this.i18n),
    }));
    const loaded = new Set(rows.map(row => row.id));
    const empty = this.i18n.t('courseAiCredits.students.noRecordsValue');
    for (const student of this.rosterStudents()) {
      if (loaded.has(student.id)) continue;
      rows.push({
        id: student.id,
        name: student.name,
        values: null,
        allocated: empty,
        consumed: empty,
        available: empty,
        alert: this.noLimit() ? '' : this.i18n.t('courseAiCredits.students.noRecords'),
      });
    }
    return rows;
  });
  readonly filtered = computed(() => {
    const term = searchableCreditName(this.search());
    const rows = this.allRows().filter(row => searchableCreditName(row.name).includes(term));
    const { key, direction } = this.sort();
    const factor = direction === 'asc' ? 1 : -1;
    const locale = this.i18n.locale();
    return rows.sort((a, b) => {
      if (key === 'name') return a.name.localeCompare(b.name, locale) * factor;
      const field = CREDIT_SORT_FIELDS[key];
      // Students without records go last in both directions: no record is not zero.
      if (!a.values) return b.values ? 1 : a.name.localeCompare(b.name, locale);
      if (!b.values) return -1;
      return compareCreditDecimal(a.values[field], b.values[field]) * factor;
    });
  });
  /** One page reaches the kit; the rank keeps its own column sort equal to the page order. */
  readonly rows = computed<GenericTableRow[]>(() => {
    const start = this.page() * this.pageSize();
    const desc = this.sort().direction === 'desc';
    return this.filtered()
      .slice(start, start + this.pageSize())
      .map((row, index, page) => {
        const rank = desc ? page.length - index : index;
        return {
          id: row.id,
          name: row.name,
          allocated: row.allocated,
          consumed: row.consumed,
          available: row.available,
          alert: row.alert,
          allocatedRank: rank,
          consumedRank: rank,
          availableRank: rank,
        };
      });
  });
  /** One course-level note instead of repeating "no limit" on every row. */
  readonly noLimit = computed(() => {
    const students = this.loadedStudents();
    return (
      students.length > 0 &&
      students.every(student => student.availability.status === 'NOT_ENFORCED')
    );
  });
  readonly studentColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courseAiCredits.students.name'), sortable: true },
    ...(['allocated', 'consumed', 'available'] as const).map(key => ({
      key: key + 'Rank',
      // In MANAGED the V1 "available" is the accounting balance: it may hold frozen credits, so it
      // is never called spendable; what each student can use now is on their detail.
      header: this.i18n.t(
        'courseAiCredits.students.' +
          (key === 'available' && this.economyManaged() ? 'accounting' : key),
      ),
      align: 'right' as const,
      sortable: true,
    })),
    ...(this.allRows().some(row => row.alert)
      ? [{ key: 'alert', header: this.i18n.t('courseAiCredits.students.alert') }]
      : []),
    ...(this.chargeable()
      ? [{ key: 'actions', header: this.i18n.t('courseAiCredits.students.actions') }]
      : []),
  ]);
  /**
   * Whether credits can be added from the rows at all. Without a course budget or a complete roster
   * the administration above already says why, so the column is left out instead of disabled.
   */
  readonly chargeable = computed(
    () =>
      this.context.canWrite() &&
      this.poolReady() &&
      !this.roster.error() &&
      this.roster.value()?.complete === true,
  );
  /** Active students of the roster: only they can receive credits. */
  private readonly activeIds = computed(
    () => new Set(this.allocationStudents().map(student => student.id)),
  );
  /** Whether a row offers the action: a student no longer active in the course gets none. */
  canCharge(studentId: string): boolean {
    return this.activeIds().has(studentId);
  }
  /** Chooses the student of a row in the administration, so no search is needed. */
  charge(studentId: string): void {
    this.activeTab.set('distribution');
    this.administration()?.choose(studentId);
  }
  /** Names start A to Z; credit columns start with the highest amount. */
  onSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    if (event.key !== 'name' && !(event.key in CREDIT_SORT_FIELDS)) return;
    const key = event.key as CreditSortKey;
    const current = this.sort();
    const first = key === 'name' ? 'asc' : 'desc';
    const direction = current.key === key ? (current.direction === 'asc' ? 'desc' : 'asc') : first;
    this.sort.set({ key, direction });
    this.page.set(0);
    this.table()?.sortKey.set(key);
    this.table()?.sortDir.set(direction);
  }
  /** Relative to this page's route, so it does not repeat the course path. */
  studentLink(studentId: string): string[] {
    return ['students', studentId];
  }
  constructor() {
    effect(() => {
      const available = this.tabs();
      const current = this.activeTab();
      if (!available.some(tab => tab.id === current)) {
        untracked(() => this.activeTab.set('balances'));
      }
    });
    // A page left out of range (pools closed meanwhile) goes back to the first one.
    effect(() => {
      const detail = this.marketPoolRead();
      if (detail.kind === 'ready' && detail.total > 0 && detail.offset >= detail.total)
        untracked(() => this.marketPoolsPage.set({ offset: 0, limit: detail.limit }));
    });
    // Another cohort starts at the first page of its Market pools.
    effect(() => {
      this.context.cohortId();
      untracked(() => this.marketPoolsPage.set({ offset: 0, limit: MARKET_POOLS_PAGE_SIZE }));
    });
    this.leaveRegistry.register(this);
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.leaveRegistry.unregister(this);
      this.leaveDecision?.(false);
    });
    maintainCourseCreditPage(
      this.search,
      this.page,
      computed(() => this.filtered().length),
      this.pageSize,
    );
    effect(() => {
      const query = this.context.query();
      if (!query) {
        this.retained.set(undefined);
        return;
      }
      if (this.summary.status() === 'resolved' && this.summary.hasValue()) {
        const data = this.summary.value();
        if (data?.courseCohortId === query.cohortId) {
          this.retained.set({ query, data });
          this.refreshStudentsOnChange(query, data);
        }
      }
    });
    pollEvery(() => this.refreshSummary(), {
      intervalMs: COURSE_CREDITS_POLL_MS,
      isBusy: () => this.summary.isLoading(),
    });
    // Angular 22 idles an undefined request without aborting its previous load.
    effect(() => {
      if (!this.context.query()) {
        this.summary.set(undefined);
        this.roster.set(undefined);
      }
    });
    effect(() => this.cursor.setStudentsQuery(this.context.query()));
    // The student chosen on their detail waits for the administration; one who is not an active
    // student of the course is dropped once the roster is complete, without choosing anyone.
    effect(() => {
      const requested = this.requestedStudent();
      const administration = this.administration();
      if (!requested || !administration?.editable()) return;
      untracked(() => {
        this.requestedStudent.set(null);
        // Used once: a reload of the page does not choose the student again. The student is chosen
        // after that navigation, which moves the focus to the page content, so the amount keeps it.
        void this.router
          .navigate([], {
            relativeTo: this.route,
            queryParams: { student: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          })
          .catch((error: unknown) => {
            this.logger.error('Could not clear the student parameter from the URL', error);
            return null;
          })
          .then(cleared => {
            if (cleared === false) this.logger.warn('The student parameter stays in the URL');
            if (this.destroyed) return;
            // The administration may have been recreated while navigating: use the live one.
            const live = this.administration();
            if (live?.editable()) {
              this.activeTab.set('distribution');
              live.choose(requested);
            }
            // Not editable right now: ask again so the effect chooses the student once it is.
            else this.requestedStudent.set(requested);
          })
          .catch((error: unknown) => this.logger.error('Could not choose the student', error));
      });
    });
    loadAllCourseCreditStudents(this.cursor, () => this.studentsCurrent());
    effect(() => {
      const pending = this.pendingStudentRefresh();
      if (!pending) return;
      if (!sameCreditQuery(pending, this.context.query())) {
        this.pendingStudentRefresh.set(undefined);
        return;
      }
      if (
        !this.studentsCurrent() ||
        this.cursor.studentsAsOf() === null ||
        this.cursor.studentsPage.isLoading() ||
        this.cursor.studentsRefresh.isLoading() ||
        this.cursor.studentsPage.error() ||
        this.cursor.studentsRefresh.error()
      )
        return;
      untracked(() => {
        this.cursor.refreshStudentsInBackground();
        this.pendingStudentRefresh.set(undefined);
      });
    });
  }
  /**
   * Automatic refresh reads only the light course summary; the student scan follows only when
   * the summary shows that something changed (see `refreshStudentsOnChange`).
   */
  refreshSummary(): void {
    if (
      this.context.query() &&
      !this.summary.isLoading() &&
      canRetryCourseCredits(this.summary.error())
    )
      this.summary.reload();
  }
  /** Retry only the roster, preserving the financial reads and the current draft. */
  retryRoster(): void {
    if (
      this.context.query() &&
      !this.roster.isLoading() &&
      canRetryCourseCredits(this.roster.error())
    )
      this.roster.reload();
  }
  /** Balance last seen in this context, to tell a change from a repeated summary. */
  private seenBalance: { query: CourseCreditQuery; balance: string } | undefined;
  /** A balance change stays pending until the student cursor can accept its refresh. */
  private readonly pendingStudentRefresh = signal<CourseCreditQuery | undefined>(undefined);
  /**
   * There is no push from llm-service: an allocation, a top-up or an AI use shows as a change of
   * the course balance, and only then are the student pages read again, in the background.
   */
  private refreshStudentsOnChange(query: CourseCreditQuery, data: ProfessorCreditSummary): void {
    const balance = JSON.stringify(data.financial.balance);
    const seen = this.seenBalance;
    this.seenBalance = { query, balance };
    if (seen && sameCreditQuery(seen.query, query) && seen.balance !== balance)
      this.pendingStudentRefresh.set(query);
  }
  /** Invalidate even an in-flight read that may have started before the write succeeded. */
  refreshAfterWrite(): void {
    this.pool.reload();
    this.budgetManager()?.refresh();
    this.seenBalance = undefined;
    this.pendingStudentRefresh.set(undefined);
    this.summary.reload();
    this.cursor.refreshStudents();
  }

  /**
   * Leaving the page (route guard): the budget decides first, since a write in flight holds the
   * admin; then values typed in the distribution, the funding request or the economy panel are
   * offered for discarding. Held commands are not drafts: they survive leaving.
   */
  canLeave(): Promise<boolean> {
    const manager = this.budgetManager();
    if (manager?.dirty()) {
      this.activeTab.set('institutional');
    }
    return (manager ? manager.canLeave() : Promise.resolve(true)).then(allow =>
      allow ? this.confirmDiscard() : false,
    );
  }

  decideDiscard(allow: boolean): void {
    this.discardOpen.set(false);
    const resolve = this.leaveDecision;
    this.leaveDecision = null;
    resolve?.(allow);
  }

  private confirmDiscard(): Promise<boolean> {
    const dirty =
      !!this.administration()?.dirty() ||
      !!this.funding()?.dirty() ||
      !!this.economyAdmin()?.dirty();
    if (!dirty) return Promise.resolve(true);
    if (this.leaveDecision) return Promise.resolve(false);
    this.discardOpen.set(true);
    return new Promise(resolve => {
      this.leaveDecision = resolve;
    });
  }
}
