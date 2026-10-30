import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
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
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCoinCounter,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericLevelBadge,
  GenericProgress,
  GenericSkeleton,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { studentProgressLink } from '../../../../../courses/data-access/student-progress-link';
import { backofficeErrorText } from '../../../08-resilience-error-api';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { BackofficeStatusService } from '../../../07-admin-dashboard-shell/data-access/backoffice-status.service';
import { FreshnessHeaderBadgeComponent } from '../../../06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component';
import { KpiDashboardService } from '../../../15-kpi-dashboard/data-access/kpi-dashboard.service';
import {
  RiskFilter,
  TeacherPanel,
  TrendFilter,
  countTrends,
  filterByName,
  filterByTrend,
  filterStudents,
  mergeLiveFreshness,
  sortStudentsByUrgency,
  toFreshnessStats,
  toIdentityMap,
} from '../../data-access/teacher-panel.models';
import { TeacherPanelService } from '../../data-access/teacher-panel.service';
import { MANUAL_ALERT_MAX_SELECTED_STUDENTS } from '../../../14-alerts/data-access/alerts.models';
import { TEACHER_PANEL_HELP_TOPICS } from '../../help-topics';
import {
  DETAIL_ACTION,
  REMIND_ACTION,
  STUDENT_PAGE_SIZE,
  buildStudentTableActions,
  StudentRowView,
  buildStudentTableColumns,
  describePanelFailure,
  isAccessDenied,
  livesSourceNoteKey,
  riskFilterItems,
  rowStudentIds,
  sameIds,
  toCourseHeading,
  toRiskFilter,
  toStudentRows,
  toTableRows,
  toTrendFilter,
  trendFilterItems,
} from '../../data-access/teacher-panel.view';
import { ManualNoticeModalComponent } from '../../ui/manual-notice-modal/manual-notice-modal.component';
import { TeacherPanelCourseFormComponent } from '../../ui/course-form/course-form.component';
import { TeacherPanelFilterMenuComponent } from '../../ui/filter-menu/filter-menu.component';
import { TeacherPanelLivesHeartsComponent } from '../../ui/lives-hearts/lives-hearts.component';
import { TeacherPanelRiskSummaryComponent } from '../../ui/risk-summary/risk-summary.component';
import { TeacherPanelStudentComparatorComponent } from '../../ui/student-comparator/student-comparator.component';
import { TeacherPanelStudentDetailComponent } from '../../ui/student-detail/student-detail.component';

/** How often the panel is read again while a course stays on screen. */
export const PANEL_REFRESH_MS = 60_000;

/** How often the freshness of the sources behind the panel is read: a light read, not the panel. */
export const FRESHNESS_REFRESH_MS = 5_000;

/** Ticks of the freshness between two tries after a failed read: once a minute, like the panel. */
const FRESHNESS_RETRY_TICKS = PANEL_REFRESH_MS / FRESHNESS_REFRESH_MS;

/**
 * Letters a search needs before it looks for anyone. One letter is in nearly every name, so it
 * would ask users-service for every student of the course and still tell the teacher nothing.
 */
export const SEARCH_MIN_LENGTH = 2;

/**
 * Smart page of the teacher panel (HU12). The course comes from the `courseId` route parameter
 * (`withComponentInputBinding`), so asking for another course reloads the panel without leaving
 * the page. It lists the students of the course most urgent first, filtered by risk level, with
 * their name and email looked up in users-service for the students on screen, and shows how fresh
 * the data behind them is. The teacher can search them by name: that asks for the name of every
 * student of the course, not only the ten on screen. A professor outside the course gets a 403 and
 * no data. There is no refresh button: the panel is read again by itself every minute, in silence,
 * and a read that fails keeps the last data on screen with a note. The freshness badge follows the
 * sources every five seconds with a light read of its own.
 */
@Component({
  selector: 'app-teacher-panel-page',
  imports: [
    FreshnessHeaderBadgeComponent,
    GenericBadge,
    GenericCoinCounter,
    GenericIcon,
    GenericLevelBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericProgress,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    HelpHintComponent,
    TeacherPanelCourseFormComponent,
    TeacherPanelFilterMenuComponent,
    TeacherPanelLivesHeartsComponent,
    TeacherPanelRiskSummaryComponent,
    TeacherPanelStudentComparatorComponent,
    TeacherPanelStudentDetailComponent,
    ManualNoticeModalComponent,
    TPipe,
  ],
  providers: [UserLookupService],
  templateUrl: './teacher-panel-page.component.html',
  styleUrl: './teacher-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelPageComponent {
  /** Help of the heading of the page. */
  protected readonly help = TEACHER_PANEL_HELP_TOPICS;

  private readonly router = inject(Router);
  private readonly teacherPanel = inject(TeacherPanelService);
  private readonly userLookup = inject(UserLookupService);
  private readonly locale = inject(LOCALE_ID);
  private readonly document = inject(DOCUMENT);
  private readonly permissions = inject(PermissionsService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly catalog = inject(AdminCourseCatalogService);
  private readonly backofficeStatus = inject(BackofficeStatusService);
  /** The platform KPIs answer 403 to anyone but an ADMIN, so only an ADMIN even asks for them. */
  private readonly kpiDashboard = this.permissions.can('viewPlatformKpis')
    ? inject(KpiDashboardService)
    : undefined;

  /** Course from the `reports/teacher/:courseId` route; absent on `reports/teacher`. */
  readonly courseId = input<string | undefined>(undefined);

  /**
   * Courses the overview already knows (by its alerts and KPIs), offered only when the T02 catalog
   * failed. With the catalog in, the list stays the catalog's: an alert or KPI of a course it does
   * not list would only add an unnamed option.
   */
  readonly knownCourseIds = computed<readonly string[]>(() => {
    if (this.catalog.state() !== 'error') {
      return [];
    }
    const ids = new Set<string>();
    for (const alert of this.backofficeStatus.alerts()) {
      if (alert.courseId && alert.courseId !== 'ALL') {
        ids.add(alert.courseId);
      }
    }
    for (const kpi of this.kpiDashboard?.courseKpis() ?? []) {
      if (kpi.courseId && kpi.courseId !== 'ALL') {
        ids.add(kpi.courseId);
      }
    }
    return [...ids].sort();
  });

  /** Risk level the panel opens filtered by (`?risk=RED`), as the overview links to it. */
  readonly risk = input<string | undefined>(undefined);

  /** The course to show: the route parameter without spaces, or undefined when there is none. */
  readonly course = computed(() => {
    const course = this.courseId()?.trim();
    return course === '' ? undefined : course;
  });

  readonly panelResource = this.teacherPanel.panelResource(() => this.course());

  /**
   * Whether the list of courses is still on its way: not asked for yet by a role that gets one, or
   * asked and not answered. A role that gets none (or a list that failed) is not waiting for it.
   */
  private readonly courseListPending = computed(() => {
    const state = this.catalog.state();
    return (
      state === 'loading' || (state === 'idle' && this.permissions.can('pickTeacherPanelCourse'))
    );
  });

  /** The course on screen as the course catalog has it, so its name needs no extra request. */
  private readonly listedCourse = computed(() => {
    const course = this.course();
    const entry = course ? this.catalog.entries().find(candidate => candidate.id === course) : null;
    return entry
      ? {
          courseBaseName: entry.name,
          status: entry.status,
          startDate: entry.startDate,
          endDate: entry.endDate,
        }
      : undefined;
  });

  /**
   * The course on screen read by its id, only when the catalog cannot name it: a course that is not
   * the user's. It waits for the catalog, so a course the catalog names sends nothing more. An
   * ADMIN never sends it: T02 answers it with a 403 to them until tpi-course#139, so a course the
   * catalog does not list reads as an unnamed course.
   */
  readonly courseResource = this.teacherPanel.courseResource(() =>
    this.listedCourse() || this.courseListPending() ? undefined : this.course(),
  );

  /**
   * The course on screen by its name, status and dates, instead of its identifier; the identifier
   * when the name could not be read. Null without a course and while the name is on its way, so
   * the identifier does not flash before the name.
   */
  readonly courseHeading = computed(() => {
    const course = this.course();
    if (!course) {
      return null;
    }
    this.i18n.lang();
    const listed = this.listedCourse();
    if (listed) {
      return toCourseHeading(listed, this.locale, this.i18n);
    }
    if (this.courseListPending() || this.courseResource.isLoading()) {
      return null;
    }
    const cohort = this.courseResource.hasValue() ? this.courseResource.value() : undefined;
    return toCourseHeading(cohort, this.locale, this.i18n);
  });

  constructor() {
    // The picker asks for the courses too, but the heading and the by-id read wait for them from the start.
    this.catalog.ensureLoaded();
  }

  /**
   * Last panel that loaded fine for the course on screen. Reading it again in the background keeps
   * it, and so does a read that fails: the table and the open detail stay with the latest data
   * instead of vanishing. A read that answers 403 does not keep it: access that was taken away
   * leaves no data on screen, as in a first read. Another course starts from nothing. value()
   * throws while a resource is in error, so it is only read once hasValue() says so.
   */
  private readonly lastPanel = linkedSignal<
    { course: string | undefined; panel: TeacherPanel | undefined; denied: boolean },
    TeacherPanel | undefined
  >({
    source: () => ({
      course: this.course(),
      panel: this.panelResource.hasValue() ? this.panelResource.value() : undefined,
      denied: isAccessDenied(this.panelResource.error()),
    }),
    computation: (current, previous) => {
      if (current.panel) {
        return current.panel;
      }
      if (current.denied) {
        return undefined;
      }
      return previous && previous.source.course === current.course ? previous.value : undefined;
    },
  });

  readonly panel = this.lastPanel.asReadonly();

  /** Why the panel cannot be shown at all: its first read failed. Null with a panel on screen. */
  readonly failure = computed(() => {
    this.i18n.lang();
    const error = this.panelResource.error();
    return error && !this.panel() ? describePanelFailure(error, this.i18n) : null;
  });

  /** Why the panel on screen could not be updated; the last data stays. */
  readonly refreshFailure = computed(() => {
    this.i18n.lang();
    const error = this.panelResource.error();
    return error && this.panel() ? describePanelFailure(error, this.i18n) : null;
  });

  /** Who each student is, for the accounts looked up so far; a student not in it is shown by id. */
  readonly identities = computed(() => toIdentityMap(this.userLookup.users()));

  /** Risk filter; another course starts again from the level in the link, or from everyone. */
  readonly filter = linkedSignal<
    { course: string | undefined; risk: string | undefined },
    RiskFilter
  >({
    source: () => ({ course: this.course(), risk: this.risk() }),
    computation: ({ risk }) => toRiskFilter(risk),
  });

  /** Evolution filter; asking for another course starts again from everyone. */
  readonly trendFilter = linkedSignal<string | undefined, TrendFilter>({
    source: () => this.course(),
    computation: () => 'ALL',
  });

  /** What the teacher typed to find a student by name; another course starts without it. */
  readonly search = linkedSignal<string | undefined, string>({
    source: () => this.course(),
    computation: () => '',
  });

  /** True once there are enough letters to search for. */
  readonly searching = computed(() => this.search().trim().length >= SEARCH_MIN_LENGTH);

  /** True while one letter is typed: not enough to search yet, and the page says so. */
  readonly searchTooShort = computed(() => this.search().trim().length === 1);

  private readonly students = computed(() => this.panel()?.students ?? []);

  /** The students whose name matches the search, all of them without one. */
  private readonly searched = computed(() =>
    filterByName(this.students(), this.identities(), this.searching() ? this.search() : ''),
  );

  /**
   * Each menu counts the students the OTHER filter and the search let through, so when they are in
   * use the numbers on the menus match what the table would show if that item were picked.
   */
  readonly filterItems = computed(() => {
    this.i18n.lang();
    return riskFilterItems(filterByTrend(this.searched(), this.trendFilter()), this.i18n);
  });

  readonly trendItems = computed(() => {
    this.i18n.lang();
    return trendFilterItems(filterStudents(this.searched(), this.filter()), this.i18n);
  });

  /** How many students got worse and better, for the cards of the summary. */
  readonly trendCounts = computed(() => countTrends(this.panel()?.students ?? []));

  readonly rows = computed(() => {
    this.i18n.lang();
    const students = this.searched();
    const visible = filterByTrend(
      filterStudents(sortStudentsByUrgency(students), this.filter()),
      this.trendFilter(),
    );
    return toStudentRows(visible, this.identities(), this.i18n, this.panel()?.livesConfig);
  });

  /**
   * i18n key of the note that says the hearts follow the global PAR-12 or the factory default,
   * because the course has no configuration of its own. Only while some student on screen has
   * hearts: without them there is no maximum to explain.
   */
  readonly livesSourceNote = computed(() => {
    const rows = this.rows();
    const withHearts = rows.find(row => row.lives !== null && row.maxLives !== null);
    return withHearts ? livesSourceNoteKey(withHearts.livesSource) : null;
  });

  /** Student whose detail is open; asking for another course closes it. */
  readonly selectedStudentId = linkedSignal<string | undefined, string | null>({
    source: () => this.course(),
    computation: () => null,
  });

  /**
   * Students the reminder modal is about: one from a row, the whole list from the toolbar. They
   * belong to the course on screen, so asking for another course empties them.
   */
  readonly remindStudents = linkedSignal<string | undefined, readonly StudentRowView[]>({
    source: () => this.course(),
    computation: () => [],
  });

  /** Course the modal was opened on: the notice only goes out while it is still on screen. */
  private remindCourseId: string | null = null;

  /** What the modal shows as the recipient: the student's name, or how many students. */
  readonly remindRecipientLabel = computed(() => {
    this.i18n.lang();
    const students = this.remindStudents();
    if (students.length === 0) return '';
    return students.length === 1
      ? students[0].name
      : this.i18n.t('admin.teacherPanel.notice.manyRecipients', { count: students.length });
  });

  /** Whether the account can send notices (`backoffice.alerts.write`). */
  readonly canSendNotices = computed(() => this.permissions.can('sendStudentNotices'));

  /** Whether the toolbar offers a notice to every student of the list on screen. */
  readonly canNoticeList = computed(
    () =>
      this.canSendNotices() &&
      this.rows().length > 0 &&
      this.rows().length <= MANUAL_ALERT_MAX_SELECTED_STUDENTS,
  );

  /** Whether the reminder modal is open; asking for another course closes it. */
  readonly remindModalOpen = linkedSignal<string | undefined, boolean>({
    source: () => this.course(),
    computation: () => false,
  });

  /** Whether a notice of the modal is in flight. */
  readonly remindSending = signal(false);

  /**
   * Idempotency key generated when the modal opens. A retry of the same notice keeps it; another
   * reason, list or course gets a new one, or the backend would answer 409 for the changed body.
   */
  readonly remindIdempotencyKey = signal('');
  private remindPayload: { courseId: string; studentIds: string; reason: string } | null = null;

  /** Whether a notice of the detail form is in flight; it guards that form against a double send. */
  readonly inlineNoticeSending = signal(false);

  /** Idempotency key generated for inline notices and kept across retries. */
  readonly inlineNoticeIdempotencyKey = signal('');
  private inlineNoticePayload: { courseId: string; studentId: string; reason: string } | null =
    null;

  /** Timestamp emitted when an inline notice is successfully confirmed, resetting the inline form. */
  readonly inlineNoticeSent = signal(0);

  /** Rows of the kit table. */
  readonly tableRows = computed(() => toTableRows(this.rows()));

  /** Looks up the typed StudentRowView for a table row (Taiga #11109). */
  studentRow(row: GenericTableRow): StudentRowView | undefined {
    const id = typeof row['id'] === 'string' ? row['id'] : '';
    return this.rows().find(r => r.studentId === id);
  }

  readonly columns = computed(() => {
    this.i18n.lang();
    return buildStudentTableColumns(this.i18n);
  });
  readonly actions = computed(() => {
    this.i18n.lang();
    return buildStudentTableActions(this.i18n, this.canSendNotices());
  });
  readonly pageSize = STUDENT_PAGE_SIZE;

  private readonly table = viewChild(GenericTable);

  /**
   * Ids of the students on the page of the table on screen (ten at most). The rows of the table are
   * rebuilt every time a name arrives, but the ids on the page are the same: comparing them by
   * content keeps whatever reads this signal from running again for each answered lookup.
   */
  private readonly visibleStudentIds = computed(
    () => rowStudentIds(this.table()?.pageRows() ?? []),
    { equal: sameIds },
  );

  /**
   * True when the accounts of the students on screen could not be read (e.g. users-service is
   * down): the panel still works, but shows ids instead of names. It looks at the visible page
   * only, so a page that failed warns and can be retried even when another page resolved before.
   * It waits for every lookup to answer, so it does not flash while some are in flight, and a
   * student users-service does not know (404) only falls back to its own id, with no warning.
   */
  readonly directoryUnavailable = computed(() => {
    if (this.userLookup.pending()) {
      return false;
    }
    const ids = this.visibleStudentIds();
    const users = this.userLookup.users();
    const failed = this.userLookup.failed();
    return ids.some(id => failed.has(id)) && !ids.some(id => users.has(id));
  });

  /** True while a search waits for the names of the students, which it needs to match them. */
  readonly searchPending = computed(() => this.searching() && this.userLookup.pending());

  /**
   * What the search cannot do right now, in words: the names are still arriving, or some students
   * have no name to match (users-service did not know them or could not be read). Empty when the
   * search sees everyone.
   */
  readonly searchNote = computed(() => {
    this.i18n.lang();
    if (!this.searching()) {
      return '';
    }
    if (this.userLookup.pending()) {
      return this.i18n.t('admin.teacherPanel.page.loadingNames');
    }
    const identities = this.identities();
    const missing = this.students().filter(student => !identities.has(student.studentId)).length;
    if (missing === 0) {
      return '';
    }
    return missing === 1
      ? this.i18n.t('admin.teacherPanel.page.searchMissingOne')
      : this.i18n.t('admin.teacherPanel.page.searchMissingMany', { count: missing });
  });

  /**
   * The kit table keeps its own page number and never resets it when its rows change. After a new
   * filter, search or course it would show a page that no longer exists, empty, with no pager to
   * come back from. It starts again at the first page only for those, never because the rows were
   * rebuilt (a refresh, or the names arriving after the panel), which would throw the user off
   * their page.
   */
  private readonly resetPageOnNewFilter = effect(() => {
    this.filter();
    this.trendFilter();
    this.search();
    this.course();
    // `go` reads the table's page; tracked, the effect would send the user back on every page change.
    untracked(() => this.table()?.go(1));
  });

  /**
   * Asks users-service only for the students on the page of the table on screen (ten at most), one
   * id each, instead of the whole users directory; the open detail is always one of them. The
   * lookup skips the ids it already asked for, so going back to a page, a filter or a refresh sends
   * nothing again. It depends on the ids of the page only, not on its rows, so a name that arrives
   * does not run it again. It is optional: a student that cannot be read keeps its id.
   */
  private readonly lookUpVisibleStudents = effect(() => {
    this.userLookup.request(this.visibleStudentIds());
  });

  /**
   * A search matches names, and a name is only known once users-service answered for that student,
   * so while something is typed it asks for the name of every student of the course, one id each, a
   * few at a time. The ones already asked for are skipped, so typing more, or reading the panel
   * again, sends nothing twice. Nothing typed, nothing extra.
   */
  private readonly lookUpEveryStudentWhenSearching = effect(() => {
    if (this.searching()) {
      this.userLookup.request(this.students().map(student => student.studentId));
    }
  });

  /**
   * Reads the panel again every minute while a course is on screen, so a panel left open does not
   * show an old one, and the freshness of its sources every five seconds, so the badge follows the
   * events as they arrive. Neither stacks: each skips a read still in flight and the ticks after a
   * read that failed (the panel is retried by the user from the note, so a backend that is down is
   * not asked again and again; the freshness is tried again once a minute). Both skip the ticks of
   * a hidden tab and read once the tab is visible again. Another course restarts them and leaving
   * the page stops them.
   */
  private readonly keepPanelFresh = effect(onCleanup => {
    if (!this.course()) {
      return;
    }
    let missedWhileHidden = false;
    let freshnessMissedWhileHidden = false;
    let freshnessTicks = 0;
    const timer = setInterval(() => {
      if (this.document.visibilityState === 'hidden') {
        missedWhileHidden = true;
        return;
      }
      this.readAgainInBackground();
    }, PANEL_REFRESH_MS);
    const freshnessTimer = setInterval(() => {
      freshnessTicks += 1;
      if (this.document.visibilityState === 'hidden') {
        freshnessMissedWhileHidden = true;
        return;
      }
      this.readFreshnessAgain(freshnessTicks % FRESHNESS_RETRY_TICKS === 0);
    }, FRESHNESS_REFRESH_MS);
    const onVisibilityChange = (): void => {
      if (this.document.visibilityState !== 'visible') {
        return;
      }
      if (missedWhileHidden) {
        missedWhileHidden = false;
        this.readAgainInBackground();
      }
      if (freshnessMissedWhileHidden) {
        freshnessMissedWhileHidden = false;
        this.readFreshnessAgain(true);
      }
    };
    this.document.addEventListener('visibilitychange', onVisibilityChange);
    onCleanup(() => {
      clearInterval(timer);
      clearInterval(freshnessTimer);
      this.document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  });

  /** The student of the open detail, built from the whole panel so a filter does not close it. */
  readonly selectedRow = computed(() => {
    this.i18n.lang();
    const id = this.selectedStudentId();
    const student = this.panel()?.students.find(candidate => candidate.studentId === id);
    return student
      ? toStudentRows([student], this.identities(), this.i18n, this.panel()?.livesConfig)[0]
      : null;
  });

  /** Goes from the open detail to the full progress of that student. */
  openSelectedProgress(): void {
    const link = this.selectedProgressLink();
    if (link) {
      void this.router.navigate([...link.commands], { queryParams: link.queryParams });
    }
  }

  /**
   * Where the open detail leads to: the full progress of the student. The course of the panel is
   * the cohort of the progress screen, and "back" returns to this same panel.
   */
  readonly selectedProgressLink = computed(() => {
    const course = this.courseId()?.trim();
    const student = this.selectedRow();
    return course && student
      ? studentProgressLink(
          course,
          student.studentId,
          `/admin/reports/teacher/${encodeURIComponent(course)}`,
        )
      : null;
  });

  /** The freshness the panel came with: the sources it reads from and how late they were. */
  private readonly panelFreshness = computed(() =>
    toFreshnessStats(this.panel()?.freshness ?? null),
  );

  /** False when the backend sent no freshness, or no source to measure it from. */
  readonly hasFreshness = computed(() => this.panelFreshness().length > 0);

  /**
   * The freshness of the sources is followed only by a role the backend serves it to (ADMIN): for
   * any other it would be a read bound to answer 403, on opening and then every minute.
   */
  private readonly followsFreshness = computed(
    () => this.hasFreshness() && this.permissions.can('followSourcesFreshness'),
  );

  /**
   * Freshness of every source, read on its own while the panel on screen carries one and the role
   * may read it. It is optional: when it cannot be read the badge keeps the freshness the panel
   * came with, and no toast is raised.
   */
  private readonly sourcesFreshnessResource = this.teacherPanel.freshnessResource(() =>
    this.followsFreshness(),
  );

  /**
   * What the badge shows: for the sources the panel reads from, the last light read when there is
   * one, and the freshness the panel came with otherwise.
   */
  readonly freshnessStats = computed(() =>
    this.sourcesFreshnessResource.hasValue()
      ? mergeLiveFreshness(this.panelFreshness(), this.sourcesFreshnessResource.value() ?? [])
      : this.panelFreshness(),
  );

  /**
   * Short status for screen readers (aria-live): the panel appears below the form and the rows
   * change with the filter without moving the focus, so the change is announced instead. A
   * failure is not repeated here: its message already has role="alert". A read in the background
   * keeps the same text, so the minute never makes the region speak, unless it fails: the note of a
   * stale panel is said here, once, and not by the callout (a region that appears together with its
   * text may not be announced). While a search waits for the names it says so, and when it cannot
   * reach some students it says that too.
   */
  readonly status = computed(() => {
    this.i18n.lang();
    const panel = this.panel();
    if (!panel) {
      return this.panelResource.isLoading()
        ? this.i18n.t('admin.teacherPanel.page.loadingPanel')
        : '';
    }
    if (this.refreshFailure()) {
      return this.i18n.t('admin.teacherPanel.page.statusRefreshFailed');
    }
    if (this.searchPending()) {
      return this.searchNote();
    }
    const shown = this.i18n.t('admin.teacherPanel.page.statusLoaded', {
      shown: this.rows().length,
      total: panel.students.length,
    });
    const note = this.searchNote();
    return note ? `${shown} ${note}` : shown;
  });

  onCourseSelected(courseId: string): void {
    void this.router.navigate(['/admin/reports/teacher', courseId]);
  }

  onTableAction(event: { row: GenericTableRow; action: GenericTableAction }): void {
    if (event.action.id === DETAIL_ACTION) {
      this.openDetail(String(event.row['id']));
      return;
    }
    if (event.action.id === REMIND_ACTION) {
      const student = this.studentRow(event.row);
      if (student) {
        this.openRemindModal([student]);
      }
    }
  }

  onRiskFilterChange(id: string): void {
    this.filter.set(toRiskFilter(id));
  }

  onTrendFilterChange(id: string): void {
    this.trendFilter.set(toTrendFilter(id));
  }

  openDetail(studentId: string): void {
    this.selectedStudentId.set(studentId);
  }

  closeDetail(): void {
    if (this.remindModalOpen()) {
      return;
    }
    this.selectedStudentId.set(null);
  }

  openRemindModal(students: readonly StudentRowView[]): void {
    if (students.length === 0) {
      return;
    }
    this.remindStudents.set(students);
    this.remindCourseId = this.course() ?? null;
    this.remindIdempotencyKey.set(crypto.randomUUID());
    this.remindPayload = null;
    this.remindModalOpen.set(true);
  }

  closeRemindModal(): void {
    if (this.remindSending()) {
      return;
    }
    this.remindModalOpen.set(false);
    this.remindIdempotencyKey.set('');
    this.remindPayload = null;
  }

  /** Whether the cross-student comparator drawer is open (Taiga #11598). */
  readonly comparatorOpen = signal<boolean>(false);

  /** Opens the student comparator drawer. */
  openComparator(): void {
    this.comparatorOpen.set(true);
  }

  /** Closes the student comparator drawer. */
  closeComparator(): void {
    this.comparatorOpen.set(false);
  }

  onInlineSendNotice(event: { student: StudentRowView; reason: string }): void {
    const currentCourse = this.course();
    if (!currentCourse || this.inlineNoticeSending()) {
      return;
    }
    this.inlineNoticeSending.set(true);

    const currentPayload = {
      courseId: currentCourse,
      studentId: event.student.studentId,
      reason: event.reason,
    };
    const isSamePayload =
      this.inlineNoticePayload !== null &&
      this.inlineNoticePayload.courseId === currentPayload.courseId &&
      this.inlineNoticePayload.studentId === currentPayload.studentId &&
      this.inlineNoticePayload.reason === currentPayload.reason;

    let idempotencyKey = this.inlineNoticeIdempotencyKey();
    if (!idempotencyKey || !isSamePayload) {
      idempotencyKey = crypto.randomUUID();
      this.inlineNoticeIdempotencyKey.set(idempotencyKey);
      this.inlineNoticePayload = currentPayload;
    }

    this.teacherPanel
      .sendManualNotice(currentCourse, event.student.studentId, event.reason, idempotencyKey)
      .subscribe({
        next: () => {
          this.inlineNoticeSending.set(false);
          this.inlineNoticeIdempotencyKey.set('');
          this.inlineNoticePayload = null;
          this.inlineNoticeSent.set(Date.now());
          this.toastService.success(this.i18n.t('admin.teacherPanel.notice.sent'));
        },
        error: (error: unknown) => {
          this.inlineNoticeSending.set(false);
          this.toastService.error(
            `${this.i18n.t('admin.teacherPanel.notice.failed')} ${backofficeErrorText(error, this.i18n).message}`,
          );
        },
      });
  }

  confirmRemindNotice(reason: string): void {
    const students = this.remindStudents();
    const currentCourse = this.course();
    if (students.length === 0 || !currentCourse || this.remindSending()) {
      return;
    }
    // Another course on screen than the one the modal was opened on: its students are not this
    // course's, so nothing is sent and the modal closes.
    if (this.remindCourseId !== currentCourse) {
      this.closeRemindModal();
      return;
    }

    this.remindSending.set(true);
    const payload = {
      courseId: currentCourse,
      studentIds: students.map(student => student.studentId).join(','),
      reason,
    };
    const samePayload =
      this.remindPayload !== null &&
      this.remindPayload.courseId === payload.courseId &&
      this.remindPayload.studentIds === payload.studentIds &&
      this.remindPayload.reason === payload.reason;
    let idempotencyKey = this.remindIdempotencyKey();
    if (!idempotencyKey || (this.remindPayload !== null && !samePayload)) {
      idempotencyKey = crypto.randomUUID();
      this.remindIdempotencyKey.set(idempotencyKey);
    }
    this.remindPayload = payload;

    this.teacherPanel
      .sendManualNotices(
        currentCourse,
        students.map(student => student.studentId),
        reason,
        idempotencyKey,
      )
      .subscribe({
        next: () => {
          this.remindSending.set(false);
          this.remindModalOpen.set(false);
          this.remindIdempotencyKey.set('');
          this.remindPayload = null;
          this.toastService.success(
            students.length === 1
              ? this.i18n.t('admin.teacherPanel.notice.sent')
              : this.i18n.t('admin.teacherPanel.notice.sentMany', { count: students.length }),
          );
        },
        error: (error: unknown) => {
          this.remindSending.set(false);
          this.toastService.error(
            `${this.i18n.t('admin.teacherPanel.notice.failed')} ${backofficeErrorText(error, this.i18n).message}`,
          );
        },
      });
  }

  /**
   * The retry of a failed read: asking for the course already on screen does not navigate anywhere.
   * The names already resolved are kept; only the lookups that failed are tried again.
   */
  refresh(): void {
    this.panelResource.reload();
    this.userLookup.retryFailed();
  }

  /** Asks again for the names that could not be read, without reading the panel again. */
  retryNames(): void {
    this.userLookup.retryFailed();
  }

  /**
   * The light read of the freshness, unless there is nothing to follow, one is open, or the last
   * one failed and it is not yet time to try again (`retryAllowed`).
   */
  private readFreshnessAgain(retryAllowed: boolean): void {
    const resource = this.sourcesFreshnessResource;
    if (!this.followsFreshness() || resource.isLoading() || (resource.error() && !retryAllowed)) {
      return;
    }
    resource.reload();
  }

  /** The read of the minute, unless one is open or the last one failed. */
  private readAgainInBackground(): void {
    if (this.panelResource.isLoading() || this.panelResource.error()) {
      return;
    }
    this.panelResource.reload();
  }
}
