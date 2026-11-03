import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericProgress,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import {
  ProfessorCourseOverview,
  professorTasks,
} from '../../data-access/professor-overview.models';
import { ProfessorOverviewService } from '../../data-access/professor-overview.service';

/** Courses the home reads at most: each one costs several requests (see the service). */
const VISIBLE_COURSES = 8;

/** One chart of the dashboard: a value per course, in the same course order in all of them. */
interface MetricRow {
  readonly id: string;
  readonly name: string;
  readonly value: number | null;
  readonly max: number;
  readonly text: string;
}

interface Metric {
  readonly key: string;
  readonly rows: readonly MetricRow[];
}

/** Sober professor home: what to do today, then how each course is doing. */
@Component({
  selector: 'app-professor-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCallout,
    GenericProgress,
    GenericSegmented,
    GenericSkeleton,
    GenericTable,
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

  protected readonly view = signal('charts');
  protected readonly viewOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'charts', label: this.i18n.t('homeSummary.professor.dashboard.charts') },
    { value: 'table', label: this.i18n.t('homeSummary.professor.dashboard.table') },
  ]);

  protected readonly metrics = computed<Metric[]>(() => {
    const list = this.courses();
    const percent = (read: (course: ProfessorCourseOverview) => number | null): MetricRow[] =>
      list.map(course => {
        const value = read(course);
        return this.row(course, value, 100, value === null ? '' : `${Math.round(value)}%`);
      });
    const maxRisk = Math.max(1, ...list.map(course => course.highRisk ?? 0));
    return [
      { key: 'approval', rows: percent(course => course.approvalRate) },
      { key: 'progress', rows: percent(course => course.progress) },
      { key: 'attendance', rows: percent(course => course.attendance) },
      {
        key: 'active',
        rows: list.map(course => {
          const known = course.active !== null && !!course.enrolled;
          return this.row(
            course,
            known ? course.active : null,
            course.enrolled ?? 1,
            known ? `${course.active} / ${course.enrolled}` : '',
          );
        }),
      },
      {
        key: 'risk',
        rows: list.map(course =>
          this.row(course, course.highRisk, maxRisk, String(course.highRisk ?? '')),
        ),
      },
    ];
  });

  protected readonly columns = computed<GenericTableColumn[]>(() =>
    ['course', 'approval', 'progress', 'active', 'attendance', 'risk'].map(key => ({
      key,
      header: this.i18n.t(`homeSummary.professor.dashboard.${key}`),
      align: key === 'course' ? ('left' as const) : ('right' as const),
    })),
  );

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.courses().map((course, index) => {
      const row: GenericTableRow = { id: course.id, course: course.name };
      for (const metric of this.metrics()) {
        const cell = metric.rows[index];
        row[metric.key] = cell.value === null ? this.noData() : cell.text;
      }
      return row;
    }),
  );

  /** Only the charts with data: a course without a value adds no row. */
  protected readonly charts = computed(() =>
    this.metrics()
      .map(metric => ({ ...metric, rows: metric.rows.filter(row => row.value !== null) }))
      .filter(metric => metric.rows.length > 0),
  );

  protected dueLabel(dueAt: string): string {
    const key = Date.parse(dueAt) < Date.now() ? 'overdue' : 'due';
    return this.i18n.t(`homeSummary.professor.tasks.${key}`, { date: this.format.date(dueAt) });
  }

  protected noData(): string {
    return this.i18n.t('homeSummary.professor.dashboard.noData');
  }

  private row(
    course: ProfessorCourseOverview,
    value: number | null,
    max: number,
    text: string,
  ): MetricRow {
    return { id: course.id, name: course.name, value, max, text };
  }
}
