import { Injectable, computed, inject } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { AccountingService } from '../../accounting/data-access/accounting.service';
import {
  StudentCourseRef,
  StudentProgressService,
} from '../../dashboard/data-access/student-progress.service';
import { AttendanceService } from './attendance/attendance.service';
import { CohortContextFacade } from './cohort-context.facade';
import { CohortGradesService } from './cohort-grades.service';
import { MembershipRole } from './course-cohort.models';
import {
  AccountProgress,
  LevelProgress,
  RoadmapProgress,
  accountProgress,
  attendanceProgress,
  gradeProgress,
  levelProgress,
  roadmapProgress,
} from './student-progress.view';

/** What the level pill of the course header shows. */
export interface CourseStudentState {
  readonly level: LevelProgress | null;
  readonly account: AccountProgress | null;
  readonly roadmap: RoadmapProgress | null;
}

/**
 * The student's standing in the course on screen, shared by the header and the blocks of the
 * "Curso" tab. Provided by the course layout, so each course reads it once. Reads the sources of
 * "Mi progreso"; a source that fails leaves its value in `null`, and only that part stays hidden.
 */
@Injectable()
export class StudentCourseOverview {
  private readonly facade = inject(CohortContextFacade);
  private readonly auth = inject(AuthService);
  private readonly accounting = inject(AccountingService);

  /** The cohort when a student is looking at it: any other role asks for nothing. */
  private readonly studentCohortId = computed(() => {
    const id = this.facade.cohort()?.id?.trim();
    return id && this.facade.membership()?.role === MembershipRole.Student ? id : undefined;
  });

  private readonly ref = computed<StudentCourseRef | undefined>(() => {
    const courseId = this.studentCohortId();
    const studentId = this.auth.currentUser()?.id?.trim();
    return courseId && studentId ? { courseId, studentId } : undefined;
  });

  private readonly progressResource = inject(StudentProgressService).progressResource(this.ref);
  private readonly levelResource = inject(StudentProgressService).ownLevelResource(() =>
    this.studentCohortId(),
  );
  private readonly gradeResource = inject(CohortGradesService).ownBreakdown(() =>
    this.studentCohortId(),
  );
  private readonly attendanceResource = inject(AttendanceService).myHistory(() =>
    this.studentCohortId(),
  );

  readonly state = computed<CourseStudentState | null>(() => {
    const courseId = this.studentCohortId();
    if (!courseId) return null;
    const accounting = this.accounting.userAccounting;
    const balance = accounting.hasValue()
      ? accounting.value()?.courses.find(course => course.courseId === courseId)
      : null;
    return {
      level: levelProgress(this.levelResource.hasValue() ? this.levelResource.value() : null),
      account: accountProgress(balance),
      roadmap: roadmapProgress(
        this.progressResource.hasValue() ? this.progressResource.value() : null,
      ),
    };
  });

  readonly grade = computed(() =>
    gradeProgress(this.gradeResource.hasValue() ? this.gradeResource.value() : null),
  );

  readonly attendance = computed(() =>
    attendanceProgress(this.attendanceResource.hasValue() ? this.attendanceResource.value() : null),
  );
}
