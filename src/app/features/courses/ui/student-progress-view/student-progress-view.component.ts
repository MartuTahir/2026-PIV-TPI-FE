import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericGradeBadge,
  GenericLevelBadge,
  GenericProgress,
  GenericSkeleton,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseGradeStatus } from '../../data-access/cohort-grades.models';
import {
  ProgressBlockState,
  StudentProgressView,
  progressStateSummaryKey,
} from '../../data-access/student-progress.view';
import { Zone } from '../../../ranking/data-access/ranking.models';
import { StudentGradeChallengesComponent } from '../student-grade-challenges/student-grade-challenges.component';

/**
 * Read-only "Mi progreso" screen: one card per source, each with its own loading, error and empty
 * state. The page owns the data; this component only draws it and asks for a retry.
 */
@Component({
  selector: 'app-student-progress-view',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericGradeBadge,
    GenericLevelBadge,
    GenericProgress,
    GenericSkeleton,
    GenericStat,
    GenericTitle,
    StudentGradeChallengesComponent,
    TPipe,
  ],
  templateUrl: './student-progress-view.component.html',
  styleUrl: './student-progress-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentProgressViewComponent {
  private readonly i18n = inject(I18nPort);

  /** Accessible XP amount in the current language. */
  readonly xpLabel = (current: number, required: number): string => {
    this.i18n.lang();
    return this.i18n.t('dashboard.studentProgress.level.progress', { current, required });
  };

  /** Screen model built by the page. */
  readonly view = input.required<StudentProgressView>();

  /** Course name, shown as context above the sections. */
  readonly courseName = input.required<string>();

  /** Cohort id used by the links back to the course. */
  readonly cohortId = input.required<string>();

  /**
   * Who is reading. `student` is the own "Mi progreso"; `staff` is a professor reading one
   * student, so the copy is in the third person and the links to the student-only screens go away.
   */
  readonly audience = input<'student' | 'staff'>('student');

  /** Whether the roadmap section is waiting for the user to pick a group. */
  readonly awaitingGroup = input<boolean>(false);

  /** Whether the progress is read by staff about someone else. */
  protected readonly isStaff = computed<boolean>(() => this.audience() === 'staff');

  /** Asks the page to reload every failed section. */
  readonly retry = output<void>();

  /**
   * One line per section, shown under its title while it is closed, so the numbers that matter
   * are readable without opening it. While a section loads or after it failed the line says so,
   * so the state is seen with every section closed; it is empty when there is nothing to say.
   */
  protected readonly summaries = computed(() => {
    this.i18n.lang();
    const view = this.view();
    const line = (key: string, params: Record<string, string | number>): string =>
      this.i18n.t(`dashboard.studentProgress.summary.${key}`, params);
    const pending = (state: ProgressBlockState): string => {
      const key = progressStateSummaryKey(state);
      return key ? this.i18n.t(key) : '';
    };
    const { states, roadmap, level, account, grade, attendance, ranking } = view;

    return {
      roadmap:
        states.roadmap === 'ready' && roadmap
          ? line('roadmap', {
              xp: roadmap.xpTotal,
              done: roadmap.completedNodes,
              total: roadmap.totalNodes,
            })
          : pending(states.roadmap),
      level:
        states.level === 'ready' && level
          ? level.maxLevel
            ? line('levelMax', { level: level.level })
            : level.levelXp > 0
              ? line('level', {
                  level: level.level,
                  current: level.currentXp,
                  required: level.levelXp,
                })
              : line('levelOnly', { level: level.level })
          : pending(states.level),
      account:
        states.account === 'ready' && account
          ? line('account', {
              coins: account.coins,
              lives: account.lives,
              max: account.maxLives,
            })
          : pending(states.account),
      grade:
        states.grade === 'ready' && grade
          ? line(grade.finalScore === null ? 'gradeNoScore' : 'grade', {
              score: grade.finalScore === null ? 0 : Math.round(grade.finalScore * 10) / 10,
              passed: grade.passed,
              failed: grade.failed,
            })
          : pending(states.grade),
      attendance:
        states.attendance === 'ready' && attendance
          ? line(attendance.percent === null ? 'attendanceNoPercent' : 'attendance', {
              percent: attendance.percent === null ? 0 : Math.round(attendance.percent),
              absences: attendance.absences,
              classes: attendance.classesGiven,
            })
          : pending(states.attendance),
      ranking:
        states.ranking === 'ready' && ranking
          ? line('ranking', {
              position: ranking.position,
              total: ranking.totalEnrolled,
              percentile: ranking.percentile,
            })
          : pending(states.ranking),
    };
  });

  /** i18n key of the grade status. */
  protected gradeStatusKey(status: CourseGradeStatus): string {
    switch (status) {
      case 'APPROVED':
        return 'dashboard.studentProgress.grade.statusApproved';
      case 'FAILED':
        return 'dashboard.studentProgress.grade.statusFailed';
      case 'IN_PROGRESS':
        return 'dashboard.studentProgress.grade.statusInProgress';
      case 'NOT_STARTED':
        return 'dashboard.studentProgress.grade.statusNotStarted';
    }
  }

  /** i18n key of the ranking zone. */
  protected zoneKey(zone: Zone): string {
    switch (zone) {
      case 'p90':
        return 'dashboard.studentProgress.ranking.zoneP90';
      case 'p10':
        return 'dashboard.studentProgress.ranking.zoneP10';
      case 'none':
        return 'dashboard.studentProgress.ranking.zoneNone';
    }
  }
}
