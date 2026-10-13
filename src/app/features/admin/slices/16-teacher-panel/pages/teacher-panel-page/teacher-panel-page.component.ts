import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericTable,
  GenericTableAction,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { FreshnessHeaderBadgeComponent } from '../../../06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component';
import {
  RiskFilter,
  TrendFilter,
  countTrends,
  filterByTrend,
  filterStudents,
  sortStudentsByUrgency,
  toFreshnessStats,
  toIdentityMap,
} from '../../data-access/teacher-panel.models';
import { TeacherPanelService } from '../../data-access/teacher-panel.service';
import {
  DETAIL_ACTION,
  STUDENT_PAGE_SIZE,
  STUDENT_TABLE_ACTIONS,
  STUDENT_TABLE_COLUMNS,
  describePanelFailure,
  riskFilterItems,
  rowStudentIds,
  sameIds,
  toCourseHeading,
  toCourseOptions,
  toRiskFilter,
  toStudentRows,
  toTableRows,
  toTrendFilter,
  trendFilterItems,
} from '../../data-access/teacher-panel.view';
import { TeacherPanelCourseFormComponent } from '../../ui/course-form/course-form.component';
import { TeacherPanelFilterMenuComponent } from '../../ui/filter-menu/filter-menu.component';
import { TeacherPanelRiskSummaryComponent } from '../../ui/risk-summary/risk-summary.component';
import { TeacherPanelStudentDetailComponent } from '../../ui/student-detail/student-detail.component';

/**
 * Smart page of the teacher panel (HU12). The course comes from the `courseId` route parameter
 * (`withComponentInputBinding`), so asking for another course reloads the panel without leaving
 * the page. It lists the students of the course most urgent first, filtered by risk level, with
 * their name and email looked up in users-service for the students on screen, and shows how fresh
 * the data behind them is. A professor outside the course gets a 403 and no data.
 */
@Component({
  selector: 'app-teacher-panel-page',
  imports: [
    FreshnessHeaderBadgeComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    GenericTable,
    GenericTitle,
    TeacherPanelCourseFormComponent,
    TeacherPanelFilterMenuComponent,
    TeacherPanelRiskSummaryComponent,
    TeacherPanelStudentDetailComponent,
  ],
  providers: [UserLookupService],
  templateUrl: './teacher-panel-page.component.html',
  styleUrl: './teacher-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelPageComponent {
  private readonly router = inject(Router);
  private readonly teacherPanel = inject(TeacherPanelService);
  private readonly userLookup = inject(UserLookupService);
  private readonly locale = inject(LOCALE_ID);

  /** Course from the `reports/teacher/:courseId` route; absent on `reports/teacher`. */
  readonly courseId = input<string | undefined>(undefined);

  /** The course to show: the route parameter without spaces, or undefined when there is none. */
  readonly course = computed(() => {
    const course = this.courseId()?.trim();
    return course === '' ? undefined : course;
  });

  readonly panelResource = this.teacherPanel.panelResource(() => this.course());

  /** The user's own courses, to pick the course from a list instead of typing its id. */
  readonly myCoursesResource = this.teacherPanel.myCoursesResource();

  /** The user's cohorts (every cohort for an ADMIN); empty while they load and when they failed. */
  private readonly myCourses = computed(() =>
    this.myCoursesResource.hasValue() ? (this.myCoursesResource.value()?.content ?? []) : [],
  );

  /**
   * Options of the course picker. Empty while they load, when they could not be read and when the
   * user has none: the form then keeps the typed identifier, so none of that ever blocks the panel.
   */
  readonly courseOptions = computed(() => toCourseOptions(this.myCourses(), this.locale));

  /** The course on screen as the user's list has it, so its name needs no extra request. */
  private readonly listedCourse = computed(() => {
    const course = this.course();
    return course ? this.myCourses().find(cohort => cohort.id === course) : undefined;
  });

  /**
   * The course on screen read by its id, only when the list cannot name it: a course that is not
   * the user's, or one beyond the first page of `/me`. It waits for the list, so a course the list
   * names sends nothing more. An ADMIN never sends it: T02 answers it with a 403 to them until
   * tpi-course#139, so they see the identifier.
   */
  readonly courseResource = this.teacherPanel.courseResource(() =>
    this.listedCourse() || this.myCoursesResource.isLoading() ? undefined : this.course(),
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
    const listed = this.listedCourse();
    if (listed) {
      return toCourseHeading(course, listed, this.locale);
    }
    if (this.myCoursesResource.isLoading() || this.courseResource.isLoading()) {
      return null;
    }
    const cohort = this.courseResource.hasValue() ? this.courseResource.value() : undefined;
    return toCourseHeading(course, cohort, this.locale);
  });

  // value() throws while a resource is in error, so it is only read once hasValue() says so.
  readonly panel = computed(() =>
    this.panelResource.hasValue() ? this.panelResource.value() : undefined,
  );

  /** Why the panel cannot be shown; null while it loads or when it loaded. */
  readonly failure = computed(() => {
    const error = this.panelResource.error();
    return error ? describePanelFailure(error) : null;
  });

  /** Who each student is, for the accounts looked up so far; a student not in it is shown by id. */
  readonly identities = computed(() => toIdentityMap(this.userLookup.users()));

  /** Risk filter; asking for another course starts again from everyone. */
  readonly filter = linkedSignal<string | undefined, RiskFilter>({
    source: () => this.course(),
    computation: () => 'ALL',
  });

  /** Evolution filter; asking for another course starts again from everyone. */
  readonly trendFilter = linkedSignal<string | undefined, TrendFilter>({
    source: () => this.course(),
    computation: () => 'ALL',
  });

  private readonly students = computed(() => this.panel()?.students ?? []);

  /**
   * Each menu counts the students the OTHER filter lets through, so when both are in use the numbers
   * on the menus match what the table would show if that item were picked.
   */
  readonly filterItems = computed(() =>
    riskFilterItems(filterByTrend(this.students(), this.trendFilter())),
  );

  readonly trendItems = computed(() =>
    trendFilterItems(filterStudents(this.students(), this.filter())),
  );

  /** How many students got worse and better, for the cards of the summary. */
  readonly trendCounts = computed(() => countTrends(this.panel()?.students ?? []));

  readonly rows = computed(() => {
    const students = this.panel()?.students ?? [];
    const visible = filterByTrend(
      filterStudents(sortStudentsByUrgency(students), this.filter()),
      this.trendFilter(),
    );
    return toStudentRows(visible, this.identities());
  });

  /** Student whose detail is open; asking for another course closes it. */
  readonly selectedStudentId = linkedSignal<string | undefined, string | null>({
    source: () => this.course(),
    computation: () => null,
  });

  /** Rows of the kit table. */
  readonly tableRows = computed(() => toTableRows(this.rows()));

  readonly columns = STUDENT_TABLE_COLUMNS;
  readonly actions = STUDENT_TABLE_ACTIONS;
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

  /**
   * The kit table keeps its own page number and never resets it when its rows change. After a new
   * filter or course it would show a page that no longer exists, empty, with no pager to come back
   * from. It starts again at the first page only for those, never because the rows were rebuilt (a
   * refresh, or the names arriving after the panel), which would throw the user off their page.
   */
  private readonly resetPageOnNewFilter = effect(() => {
    this.filter();
    this.trendFilter();
    this.course();
    this.table()?.go(1);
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

  /** True while the panel is read again with the previous one still on screen. */
  readonly refreshing = computed(
    () => this.panelResource.isLoading() && this.panel() !== undefined,
  );

  /** The student of the open detail, built from the whole panel so a filter does not close it. */
  readonly selectedRow = computed(() => {
    const id = this.selectedStudentId();
    const student = this.panel()?.students.find(candidate => candidate.studentId === id);
    return student ? toStudentRows([student], this.identities())[0] : null;
  });

  readonly freshnessStats = computed(() => toFreshnessStats(this.panel()?.freshness ?? null));

  /** False when the backend sent no freshness, or no source to measure it from. */
  readonly hasFreshness = computed(() => this.freshnessStats().length > 0);

  /**
   * Short status for screen readers (aria-live): the panel appears below the form and the rows
   * change with the filter without moving the focus, so the change is announced instead. A
   * failure is not repeated here: its message already has role="alert".
   */
  readonly status = computed(() => {
    if (this.refreshing()) {
      return 'Actualizando el panel.';
    }
    if (this.panelResource.isLoading()) {
      return 'Cargando el panel del curso.';
    }
    const panel = this.panel();
    return panel
      ? `Panel cargado. Mostrando ${this.rows().length} de ${panel.students.length} alumnos.`
      : '';
  });

  onCourseSelected(courseId: string): void {
    void this.router.navigate(['/admin/reports/teacher', courseId]);
  }

  onTableAction(event: { row: GenericTableRow; action: GenericTableAction }): void {
    if (event.action.id === DETAIL_ACTION) {
      this.openDetail(String(event.row['id']));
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
    this.selectedStudentId.set(null);
  }

  /**
   * Reads the panel again: asking for the course already on screen does not navigate anywhere. The
   * names already resolved are kept; only the lookups that failed are tried again.
   */
  refresh(): void {
    this.panelResource.reload();
    this.userLookup.retryFailed();
  }
}
