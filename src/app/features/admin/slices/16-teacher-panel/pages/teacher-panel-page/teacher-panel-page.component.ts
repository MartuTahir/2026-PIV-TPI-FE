import {
  ChangeDetectionStrategy,
  Component,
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
  GenericRadioGroup,
  GenericSpinner,
  GenericTable,
} from '@2026-p4-fe/ui';

import { FreshnessHeaderBadgeComponent } from '../../../06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component';
import {
  RiskFilter,
  filterStudents,
  sortStudentsByUrgency,
  toFreshnessStats,
} from '../../data-access/teacher-panel.models';
import { TeacherPanelService } from '../../data-access/teacher-panel.service';
import {
  STUDENT_COLUMNS,
  STUDENT_PAGE_SIZE,
  describePanelFailure,
  riskFilterOptions,
  toRiskFilter,
  toStudentRows,
} from '../../data-access/teacher-panel.view';
import { TeacherPanelCourseFormComponent } from '../../ui/course-form/course-form.component';
import { TeacherPanelRiskSummaryComponent } from '../../ui/risk-summary/risk-summary.component';

/**
 * Smart page of the teacher panel (HU12). The course comes from the `courseId` route parameter
 * (`withComponentInputBinding`), so asking for another course reloads the panel without leaving
 * the page. It lists the students of the course most urgent first, filtered by risk level, and
 * shows how fresh the data behind them is. A professor outside the course gets a 403 and no data.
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
    GenericRadioGroup,
    GenericSpinner,
    GenericTable,
    TeacherPanelCourseFormComponent,
    TeacherPanelRiskSummaryComponent,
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

  /** Risk filter; asking for another course starts again from everyone. */
  readonly filter = linkedSignal<string | undefined, RiskFilter>({
    source: () => this.course(),
    computation: () => 'ALL',
  });

  readonly filterOptions = computed(() => {
    const panel = this.panel();
    return panel ? riskFilterOptions(panel) : [];
  });

  readonly rows = computed(() => {
    const students = this.panel()?.students ?? [];
    return toStudentRows(filterStudents(sortStudentsByUrgency(students), this.filter()));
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

  readonly columns = STUDENT_COLUMNS;
  readonly pageSize = STUDENT_PAGE_SIZE;

  private readonly table = viewChild(GenericTable);

  /**
   * The kit table keeps its own page number and never resets it when its rows change. After a
   * filter leaves fewer rows than the page the user was on, it would show an empty page with no
   * pager to come back from, so every new filter or course goes back to the first page.
   */
  private readonly resetPageOnNewRows = effect(() => {
    this.filter();
    this.course();
    this.table()?.go(1);
  });

  onCourseSelected(courseId: string): void {
    void this.router.navigate(['/admin/reports/teacher', courseId]);
  }

  onFilterChange(value: string | undefined): void {
    this.filter.set(toRiskFilter(value));
  }

  /** Reads the panel again: asking for the course already on screen does not navigate anywhere. */
  refresh(): void {
    this.panelResource.reload();
  }
}
