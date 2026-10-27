import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../../core/auth/auth.service';

import { AccountingService } from '../../../accounting/data-access/accounting.service';
import {
  StudentCourseRef,
  StudentProgressService,
} from '../../../dashboard/data-access/student-progress.service';
import { RankingDataPort } from '../../../ranking/data-access/ranking-data.port';

import { AttendanceService } from '../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { MembershipRole } from '../../data-access/course-cohort.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import {
  ProgressBlockState,
  StudentProgressBlock,
  progressBlockStateOf,
  rankingProgress,
  studentProgressView,
} from '../../data-access/student-progress.view';
import { StudentProgressViewComponent } from '../../ui/student-progress-view/student-progress-view.component';

/**
 * "Mi progreso" of the signed-in student in one course. Every section reads its own source and
 * explains its own failure, so one unavailable service does not hide the rest.
 */
@Component({
  selector: 'app-student-progress-page',
  imports: [StudentProgressViewComponent],
  template: `
    <app-student-progress-view
      [view]="view()"
      [courseName]="courseName()"
      [cohortId]="cohortId() ?? ''"
      (retry)="retry()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentProgressPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly auth = inject(AuthService);
  private readonly progressService = inject(StudentProgressService);
  private readonly accounting = inject(AccountingService);
  private readonly grades = inject(CohortGradesService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly rankingPort = inject(RankingDataPort);

  /** Cohort of the route, resolved by the course shell. */
  readonly cohortId = computed<string | undefined>(() => {
    const id = this.facade.cohort()?.id?.trim();
    return id?.length ? id : undefined;
  });

  /** Course name shown above the sections. */
  readonly courseName = computed<string>(() => this.facade.cohort()?.courseBaseName?.trim() ?? '');

  /** This page belongs to a student member: any other role does not even ask for progress. */
  private readonly isStudentMember = computed(
    () => this.facade.membership()?.role === MembershipRole.Student,
  );

  /** Student and course the progress read needs; the signed-in student is `me`. */
  private readonly progressRef = computed<StudentCourseRef | undefined>(() => {
    const courseId = this.cohortId();
    const studentId = this.auth.currentUser()?.id?.trim();
    return this.isStudentMember() && courseId && studentId ? { courseId, studentId } : undefined;
  });

  /** XP, streak and node statuses of the student in the course. */
  readonly progress = this.progressService.progressResource(this.progressRef);

  /** Level and XP bar, resolved by Roadmap against the level curve. */
  readonly level = this.progressService.ownLevelResource(() =>
    this.isStudentMember() ? this.cohortId() : undefined,
  );

  /** Coins and lives of the course, from Accounting. */
  private readonly accountResource = this.accounting.userAccounting;

  /** Balance of this course; Accounting leaves out the courses it cannot read. */
  readonly account = computed(() => {
    const courseId = this.cohortId();
    return courseId && this.accountResource.hasValue()
      ? (this.accountResource.value()?.courses.find(course => course.courseId === courseId) ?? null)
      : null;
  });

  /** Grade Motor computed for the signed-in student. */
  readonly grade = this.grades.ownBreakdown(() => this.cohortId());

  /** Attendance history of the signed-in student. */
  readonly attendance = this.attendanceService.myHistory(() => this.cohortId(), { quiet: true });

  /** Course ranking; the port returns the student view for a student session. */
  readonly ranking = rxResource({
    params: () => this.cohortId(),
    stream: ({ params }) => this.rankingPort.getRanking(params),
  });

  /** State of every section, computed from its own request. */
  readonly states = computed<Record<StudentProgressBlock, ProgressBlockState>>(() => ({
    roadmap: progressBlockStateOf(this.progress, this.progress.hasValue()),
    level: progressBlockStateOf(this.level, this.level.hasValue()),
    account: progressBlockStateOf(this.accountResource, this.account() !== null),
    grade: progressBlockStateOf(this.grade, this.grade.hasValue()),
    attendance: progressBlockStateOf(this.attendance, this.attendance.hasValue()),
    ranking: progressBlockStateOf(
      this.ranking,
      this.ranking.hasValue() && rankingProgress(this.ranking.value()) !== null,
    ),
  }));

  /** Screen model, with the wire models mapped once. */
  readonly view = computed(() =>
    studentProgressView(
      {
        progress: this.progress.hasValue() ? this.progress.value() : null,
        level: this.level.hasValue() ? this.level.value() : null,
        account: this.account(),
        grade: this.grade.hasValue() ? this.grade.value() : null,
        attendance: this.attendance.hasValue() ? this.attendance.value() : null,
        ranking: this.ranking.hasValue() ? this.ranking.value() : null,
      },
      this.states(),
    ),
  );

  /** Reloads every section that failed, keeping the ones that already answered. */
  retry(): void {
    this.progress.reload();
    this.level.reload();
    this.accountResource.reload();
    this.grade.reload();
    this.attendance.reload();
    this.ranking.reload();
  }
}
