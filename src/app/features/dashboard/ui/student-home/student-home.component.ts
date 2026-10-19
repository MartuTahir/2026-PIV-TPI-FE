import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericDashboard,
  GenericEmptyState,
  GenericListItem,
  GenericSkeleton,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CourseStatsService } from '../../../accounting/data-access/course-stats.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { MyAttempt, myAttemptAction } from '../../../challenges/data-access/my-attempts.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { toRecentCourseCard } from '../../data-access/dashboard-home.models';
import { HomeAttendanceRowComponent } from '../home-attendance-row/home-attendance-row.component';
import { RecentCoursesComponent } from '../recent-courses/recent-courses.component';

/** Student preview composed from the existing course carousel, attendance and attempt history. */
@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericDashboard,
    GenericEmptyState,
    GenericListItem,
    GenericSkeleton,
    GenericStat,
    GenericTitle,
    HomeAttendanceRowComponent,
    RecentCoursesComponent,
    TPipe,
  ],
  template: `
    <generic-dashboard class="summary">
      <generic-stat
        icon="book"
        [label]="'homeSummary.student.activeCourses' | t"
        [value]="totalCourses()"
      />
      <generic-stat
        icon="star"
        [label]="'homeSummary.student.results' | t"
        [value]="attempts.hasValue() ? completed().length : '—'"
        [hint]="'homeSummary.student.resultsHint' | t"
      />
      <generic-stat
        icon="clock"
        [label]="'homeSummary.student.inProgress' | t"
        [value]="attempts.hasValue() ? inProgress().length : '—'"
      />
    </generic-dashboard>

    <app-recent-courses
      [courses]="recentCourses()"
      (opened)="openCourse($event)"
      (openRoadmap)="openRoadmap($event)"
    />

    <div class="details">
      <generic-card padding="md">
        <section aria-labelledby="my-attendance-heading">
          <div class="panel-head">
            <generic-title [level]="2" id="my-attendance-heading">
              {{ 'homeSummary.student.attendanceTitle' | t }}
            </generic-title>
            <a genericButton variant="ghost" size="sm" routerLink="/courses">
              {{ 'dashboard.viewCourses' | t }}
            </a>
          </div>
          @if (visibleCourses().length === 0) {
            <generic-empty-state [description]="'homeSummary.student.noCourses' | t" />
          } @else {
            <ul class="rows">
              @for (course of visibleCourses(); track course.id) {
                <li>
                  <app-home-attendance-row
                    [cohortId]="course.id"
                    [name]="course.courseBaseName"
                    [isStudent]="true"
                  />
                </li>
              }
            </ul>
          }
        </section>
      </generic-card>

      <generic-card padding="md">
        <section aria-labelledby="my-results-heading" [attr.aria-busy]="attempts.isLoading()">
          <div class="panel-head">
            <generic-title [level]="2" id="my-results-heading">
              {{ 'homeSummary.student.resultsTitle' | t }}
            </generic-title>
            <a genericButton variant="ghost" size="sm" routerLink="/attempts">
              {{ 'homeSummary.student.viewAttempts' | t }}
            </a>
          </div>
          @if (attempts.isLoading()) {
            <generic-skeleton variant="text" [lines]="3" />
          } @else if (attempts.error()) {
            <generic-empty-state [description]="'homeSummary.unavailable' | t" />
          } @else if (completed().length === 0 && inProgress().length === 0) {
            <generic-empty-state [description]="'homeSummary.student.noAttempts' | t" />
          } @else {
            <ul class="rows">
              @for (attempt of completed().slice(0, 2); track attempt.detail.attemptId) {
                <li>
                  <generic-list-item
                    [title]="attempt.title ?? ('homeSummary.student.untitled' | t)"
                    [meta]="'homeSummary.student.completed' | t"
                    [link]="attemptRoute(attempt)"
                  >
                    <generic-badge trailing tone="primary" size="sm">
                      {{ attempt.detail.effectiveScore ?? attempt.detail.score }} / 100
                    </generic-badge>
                  </generic-list-item>
                </li>
              }
              @if (inProgress()[0]; as attempt) {
                <li>
                  <generic-list-item
                    [title]="attempt.title ?? ('homeSummary.student.untitled' | t)"
                    [meta]="'homeSummary.student.continue' | t"
                    [link]="attemptRoute(attempt)"
                  >
                    <generic-badge trailing tone="gold" size="sm">
                      {{ 'homeSummary.student.inProgress' | t }}
                    </generic-badge>
                  </generic-list-item>
                </li>
              }
            </ul>
          }
          <p class="caption">{{ 'homeSummary.student.scoreNote' | t }}</p>
        </section>
      </generic-card>
    </div>
  `,
  styleUrl: './student-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentHomeComponent {
  private readonly router = inject(Router);
  private readonly stats = inject(CourseStatsService).statsByCourse;
  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly totalCourses = input.required<number>();
  protected readonly visibleCourses = computed(() => this.cohorts().slice(0, 3));
  protected readonly recentCourses = computed(() =>
    this.cohorts().map(cohort => toRecentCourseCard(cohort, this.stats().get(cohort.id) ?? null)),
  );

  protected readonly attempts = inject(MyAttemptsService).resource(() => ({
    page: 0,
    size: 10,
    search: '',
    status: '',
    type: '',
  }));
  protected readonly completed = computed(() =>
    (this.attempts.hasValue() ? this.attempts.value().data : []).filter(
      attempt => attempt.detail.status === 'COMPLETED' && attempt.detail.score !== null,
    ),
  );
  protected readonly inProgress = computed(() =>
    (this.attempts.hasValue() ? this.attempts.value().data : []).filter(attempt =>
      ['STARTED', 'PROVISIONING'].includes(attempt.detail.status),
    ),
  );

  protected attemptRoute(attempt: MyAttempt): string {
    const action = myAttemptAction(attempt);
    return action?.queryParams ? '/attempts' : (action?.url ?? '/attempts');
  }

  protected openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId, 'general']);
  }

  protected openRoadmap(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }
}
