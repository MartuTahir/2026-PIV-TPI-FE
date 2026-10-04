import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { FreshnessHeaderBadgeComponent } from '../../../06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component';
import {
  RiskFilter,
  filterStudents,
  sortStudentsByUrgency,
  toFreshnessStats,
  toIdentityMap,
} from '../../data-access/teacher-panel.models';
import { TeacherPanelService } from '../../data-access/teacher-panel.service';
import {
  describePanelFailure,
  riskFilterItems,
  toStudentRows,
} from '../../data-access/teacher-panel.view';
import { TeacherPanelCourseFormComponent } from '../../ui/course-form/course-form.component';
import { TeacherPanelRiskFilterComponent } from '../../ui/risk-filter/risk-filter.component';
import { TeacherPanelRiskSummaryComponent } from '../../ui/risk-summary/risk-summary.component';
import { TeacherPanelStudentTableComponent } from '../../ui/student-table/student-table.component';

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
    TeacherPanelCourseFormComponent,
    TeacherPanelRiskFilterComponent,
    TeacherPanelRiskSummaryComponent,
    TeacherPanelStudentTableComponent,
  ],
  templateUrl: './teacher-panel-page.component.html',
  styleUrl: './teacher-panel-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelPageComponent {
  private readonly router = inject(Router);
  private readonly teacherPanel = inject(TeacherPanelService);

  /** Course from the `reports/teacher/:courseId` route; absent on `reports/teacher`. */
  readonly courseId = input<string | undefined>(undefined);

  /** The course to show: the route parameter without spaces, or undefined when there is none. */
  readonly course = computed(() => {
    const course = this.courseId()?.trim();
    return course === '' ? undefined : course;
  });

  readonly panelResource = this.teacherPanel.panelResource(() => this.course());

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

  readonly filterItems = computed(() => {
    const panel = this.panel();
    return panel ? riskFilterItems(panel) : [];
  });

  readonly rows = computed(() => {
    const students = this.panel()?.students ?? [];
    return toStudentRows(
      filterStudents(sortStudentsByUrgency(students), this.filter()),
      this.identities(),
    );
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

  onFilterChange(filter: RiskFilter): void {
    this.filter.set(filter);
  }

  /** Reads the panel again: asking for the course already on screen does not navigate anywhere. */
  refresh(): void {
    this.panelResource.reload();
  }
}
