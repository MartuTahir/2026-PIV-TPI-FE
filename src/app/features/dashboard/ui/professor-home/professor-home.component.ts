import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { professorTasks } from '../../data-access/professor-overview.models';
import { ProfessorOverviewService } from '../../data-access/professor-overview.service';

/** Courses the home reads at most: each one costs several requests (see the service). */
const VISIBLE_COURSES = 8;

/** Tasks the home lists at most; the rest are counted below the list. */
const VISIBLE_TASKS = 5;

/** Sober professor home: what to do today, then how each course is doing. */
@Component({
  selector: 'app-professor-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCallout,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './professor-home.component.html',
  styleUrl: './professor-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorHomeComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly totalCourses = input.required<number>();

  protected readonly visible = computed(() => this.cohorts().slice(0, VISIBLE_COURSES));
  protected readonly overview = inject(ProfessorOverviewService).overview(this.visible);
  protected readonly courses = computed(() =>
    this.overview.hasValue() ? (this.overview.value() ?? []) : [],
  );
  protected readonly tasks = computed(() => professorTasks(this.courses()));
  protected readonly firstCourse = computed(() => {
    const [only] = this.courses();
    return this.courses().length === 1 && !only.enrolled ? only : null;
  });

  protected readonly shownTasks = computed(() => this.tasks().slice(0, VISIBLE_TASKS));
  protected readonly moreTasks = computed(() => this.tasks().length - this.shownTasks().length);
  /** Courses left out of the table, so the professor knows the list is not complete. */
  protected readonly partial = computed(() => this.totalCourses() > this.visible().length);

  /** Each metric column, and whether some course has a value for it. */
  private readonly known = computed<Record<string, boolean>>(() => {
    const list = this.courses();
    const some = (read: (course: (typeof list)[number]) => unknown): boolean =>
      list.some(course => read(course) !== null);
    return {
      approval: some(course => course.approvalRate),
      progress: some(course => course.progress),
      active: list.some(course => course.active !== null && !!course.enrolled),
      attendance: some(course => course.attendance),
      risk: some(course => course.highRisk),
    };
  });

  /** A column with no value in any course is left out: a column of "No data" reads as broken. */
  protected readonly columns = computed<GenericTableColumn[]>(() =>
    ['course', 'approval', 'progress', 'active', 'attendance', 'risk']
      .filter(key => key === 'course' || this.known()[key])
      .map(key => ({
        key,
        header: this.i18n.t(`homeSummary.professor.dashboard.${key}`),
        align: key === 'course' ? ('left' as const) : ('right' as const),
        // Only students at high risk ask for action, so only they get the danger mark.
        ...(key === 'risk'
          ? {
              dot: (row: GenericTableRow) => (Number(row['risk']) > 0 ? 'var(--tpi-danger)' : null),
            }
          : {}),
      })),
  );

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.courses().map(course => {
      const known = course.active !== null && !!course.enrolled;
      return {
        id: course.id,
        course: course.name,
        approval: this.percent(course.approvalRate),
        progress: this.percent(course.progress),
        active: known ? `${course.active} / ${course.enrolled}` : this.noData(),
        attendance: this.percent(course.attendance),
        risk: course.highRisk === null ? this.noData() : String(course.highRisk),
      };
    }),
  );

  protected dueLabel(dueAt: string): string {
    const key = Date.parse(dueAt) < Date.now() ? 'overdue' : 'due';
    return this.i18n.t(`homeSummary.professor.tasks.${key}`, { date: this.format.date(dueAt) });
  }

  protected noData(): string {
    return this.i18n.t('homeSummary.professor.dashboard.noData');
  }

  private percent(value: number | null): string {
    return value === null ? this.noData() : `${Math.round(value)}%`;
  }
}
