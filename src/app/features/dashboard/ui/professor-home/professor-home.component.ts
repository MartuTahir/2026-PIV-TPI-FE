import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  GenericButtonStyle,
  GenericProgress,
  GenericSkeleton,
  GenericStat,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { readCohortSettings } from '../../../courses/data-access/cohort-settings.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { courseTermLabel } from '../../../courses/data-access/course-term';
import {
  ProfessorCourseOverview,
  ProfessorTask,
  ProfessorTaskKind,
  professorTasks,
  professorTotals,
  runningCoursesFirst,
} from '../../data-access/professor-overview.models';
import { ProfessorOverviewService } from '../../data-access/professor-overview.service';

/** Courses the home reads at most: each one costs several requests (see the service). */
const VISIBLE_COURSES = 8;

/** Rows each list shows at most; the rest are counted below it. */
const VISIBLE_ROWS = 5;

const DAY_MS = 86_400_000;

/** Today as `YYYY-MM-DD` in the professor's time zone. */
function localDay(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** One number of the summary strip. */
interface SummaryStat {
  readonly key: string;
  readonly value: number;
  readonly of?: string;
  readonly bar?: number;
  readonly hint?: string;
  /** Where the number leads: the first task of its kind. None when there is nothing to do. */
  readonly link: readonly string[] | null;
  /** Query of that link, as the task line uses it. */
  readonly queryParams?: Readonly<Record<string, string>> | null;
}

/** One row of "Tus cursos". */
interface CourseRow {
  readonly course: ProfessorCourseOverview;
  readonly color: string;
  readonly period: string;
  readonly tasks: number;
}

/**
 * Sober professor home: a sentence and a few numbers that sum up the day, what to do, and a short
 * list of the courses. The analysis of each course lives in the teacher panel, linked once.
 */
@Component({
  selector: 'app-professor-home',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    GenericButtonStyle,
    GenericProgress,
    GenericSkeleton,
    GenericStat,
    GenericText,
    GenericTitle,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './professor-home.component.html',
  styleUrl: './professor-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorHomeComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly permissions = inject(PermissionsService);

  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly totalCourses = input.required<number>();

  /** The courses read: the ones being taught today first, so the next term does not hide them. */
  protected readonly visible = computed(() =>
    runningCoursesFirst(this.cohorts(), localDay(new Date())).slice(0, VISIBLE_COURSES),
  );
  protected readonly overview = inject(ProfessorOverviewService).overview(this.visible);
  protected readonly courses = computed(() =>
    this.overview.hasValue() ? (this.overview.value() ?? []) : [],
  );
  protected readonly tasks = computed(() =>
    professorTasks(this.courses(), { submissions: this.permissions.can('authorChallenges') }),
  );
  /**
   * The lines of "Para atender": the alerts stay in their number on top. They are signals to look
   * at, not work to finish, and one line per course would push the corrections out of the list.
   */
  protected readonly todo = computed(() => this.tasks().filter(task => task.kind !== 'alerts'));
  protected readonly firstCourse = computed(() => {
    const [only] = this.courses();
    // Only a confirmed empty course: a count that could not be read (`null`) is unknown, not zero.
    return this.courses().length === 1 && only.enrolled === 0 ? only : null;
  });

  /**
   * Nothing could be read: every value of every course came back empty. The service turns each
   * failed read into `null`, so this is how a gateway or session failure shows up.
   */
  protected readonly failed = computed(() => {
    const list = this.courses();
    return (
      list.length > 0 &&
      list.every(
        course =>
          course.active === null &&
          course.enrolled === null &&
          course.pendingChallenges === null &&
          course.appeals === null &&
          course.alerts === null &&
          course.requests === null,
      )
    );
  });

  protected readonly shownTasks = computed(() => this.todo().slice(0, VISIBLE_ROWS));
  protected readonly moreTasks = computed(() => this.todo().length - this.shownTasks().length);
  protected readonly canOpenPanel = computed(() => this.permissions.can('viewTeacherPanel'));

  protected readonly totals = computed(() => professorTotals(this.courses()));

  /** The numbers of the strip; a value no course could read is left out, never shown as 0. */
  protected readonly stats = computed<SummaryStat[]>(() => {
    const totals = this.totals();
    const firstOf = (kind: ProfessorTaskKind): ProfessorTask | undefined =>
      this.tasks().find(task => task.kind === kind);
    const none = this.i18n.t('homeSummary.professor.stats.none');
    const stats: SummaryStat[] = [];
    const add = (
      key: string,
      kind: ProfessorTaskKind,
      value: number | null,
      hint: string,
    ): void => {
      if (value === null) return;
      const task = firstOf(kind);
      stats.push({
        key,
        value,
        hint: value > 0 ? hint : none,
        link: task?.link ?? null,
        queryParams: task?.queryParams ?? null,
      });
    };
    add(
      'challenges',
      'answers',
      totals.challenges,
      totals.firstDue
        ? this.i18n.t('homeSummary.professor.stats.firstDue', { when: this.when(totals.firstDue) })
        : '',
    );
    add('appeals', 'appeals', totals.appeals, '');
    add('alerts', 'alerts', totals.alerts, '');
    add('requests', 'requests', totals.requests, '');
    if (totals.active !== null && totals.enrolled) {
      stats.push({
        key: 'active',
        value: totals.active,
        of: `/ ${totals.enrolled}`,
        bar: Math.round((totals.active / totals.enrolled) * 100),
        link: null,
      });
    }
    return stats;
  });

  /** Courses with something to do first, then the most active; the rest are counted below. */
  protected readonly courseRows = computed<CourseRow[]>(() => {
    const cohorts = new Map(this.visible().map(cohort => [cohort.id, cohort]));
    const pending = new Map<string, number>();
    for (const task of this.todo()) {
      pending.set(task.courseId, (pending.get(task.courseId) ?? 0) + 1);
    }
    return this.courses()
      .map(course => {
        const cohort = cohorts.get(course.id);
        return {
          course,
          color: cohort ? readCohortSettings(cohort.settings).color : '',
          period: cohort ? courseTermLabel(cohort.startDate, cohort.endDate, this.i18n) : '',
          tasks: pending.get(course.id) ?? 0,
        };
      })
      .sort((a, b) => b.tasks - a.tasks || (b.course.active ?? -1) - (a.course.active ?? -1))
      .slice(0, VISIBLE_ROWS);
  });
  protected readonly moreCourses = computed(() =>
    Math.max(0, this.totalCourses() - this.courseRows().length),
  );

  /** "hoy", "mañana" or "el 06/11/2026", for the sentences that name a deadline. */
  protected when(dueAt: string): string {
    const day = (time: number): number =>
      Math.floor((time - new Date(time).getTimezoneOffset() * 60_000) / DAY_MS);
    const days = day(Date.parse(dueAt)) - day(Date.now());
    if (days === 0) return this.i18n.t('homeSummary.professor.when.today');
    if (days === 1) return this.i18n.t('homeSummary.professor.when.tomorrow');
    return this.i18n.t('homeSummary.professor.when.date', { date: this.format.date(dueAt) });
  }

  protected dueLabel(dueAt: string): string {
    return Date.parse(dueAt) < Date.now()
      ? this.i18n.t('homeSummary.professor.tasks.overdue', { date: this.format.date(dueAt) })
      : this.i18n.t('homeSummary.professor.tasks.due', { when: this.when(dueAt) });
  }

  protected challengesText(count: number): string {
    return this.i18n.t(
      `homeSummary.professor.summary.${count === 1 ? 'challengesOne' : 'challengesOther'}`,
      { count },
    );
  }
}
