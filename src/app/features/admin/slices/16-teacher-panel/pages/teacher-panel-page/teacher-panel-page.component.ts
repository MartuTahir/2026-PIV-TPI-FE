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
 * their name and email taken from the users directory, and shows how fresh the data behind them
 * is. A professor outside the course gets a 403 and no data.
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
  templateUrl: './teacher-panel-page.component.html',
  styleUrl: './teacher-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelPageComponent {
  private readonly router = inject(Router);
  private readonly teacherPanel = inject(TeacherPanelService);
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

  /**
   * Options of the course picker. Empty while they load, when they could not be read and for a
   * role T02 does not list cohorts to (an ADMIN today): the form then keeps the typed identifier,
   * so none of that ever blocks the panel.
   */
  readonly courseOptions = computed(() =>
    toCourseOptions(
      this.myCoursesResource.hasValue() ? (this.myCoursesResource.value()?.content ?? []) : [],
      this.locale,
    ),
  );

  // value() throws while a resource is in error, so it is only read once hasValue() says so.
  readonly panel = computed(() =>
    this.panelResource.hasValue() ? this.panelResource.value() : undefined,
  );

  /** Why the panel cannot be shown; null while it loads or when it loaded. */
  readonly failure = computed(() => {
    const error = this.panelResource.error();
    return error ? describePanelFailure(error) : null;
  });

  /**
   * True once a course is asked for. It is a computed on purpose: it only changes when it flips,
   * so moving from one course to another does not make the directory resource ask again.
   */
  private readonly hasCourse = computed(() => this.course() !== undefined);

  /** Users directory, for the names and emails of the ids of the panel; read once a course is asked for. */
  readonly directoryResource = this.teacherPanel.directoryResource(() => this.hasCourse());

  /** Who each student is; empty while the directory loads or when it could not be read. */
  readonly identities = computed(() =>
    toIdentityMap(this.directoryResource.hasValue() ? (this.directoryResource.value() ?? []) : []),
  );

  /** True when the directory failed: the panel still works, but shows ids instead of names. */
  readonly directoryUnavailable = computed(() => Boolean(this.directoryResource.error()));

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

  /** Reads the panel again: asking for the course already on screen does not navigate anywhere. */
  refresh(): void {
    this.panelResource.reload();
  }
}
