import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericListItem,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { skipErrorToast } from '../../../../core/http';
import { TPipe } from '../../../../core/i18n';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { MyAttempt, myAttemptAction } from '../../../challenges/data-access/my-attempts.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { toStudentCourse } from '../../../courses/data-access/student-courses.models';
import { StudentCourseCardComponent } from '../../../courses/ui/student-course-card/student-course-card.component';
import { HomeAttendanceRowComponent } from '../home-attendance-row/home-attendance-row.component';

/** Student preview composed from the existing course carousel, attendance and attempt history. */
@Component({
  selector: 'app-student-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericListItem,
    GenericSkeleton,
    GenericTitle,
    HomeAttendanceRowComponent,
    StudentCourseCardComponent,
    TPipe,
  ],
  template: `
    <section class="courses" aria-labelledby="recent-courses-heading">
      <generic-title [level]="2" id="recent-courses-heading">
        {{ 'dashboard.recentCourses.title' | t }}
      </generic-title>
      @if (courseCards().length === 0) {
        <generic-empty-state
          [title]="'dashboard.recentCourses.emptyTitle' | t"
          [description]="'dashboard.recentCourses.emptyDescription' | t"
        />
      } @else {
        <div class="courses-grid">
          @for (course of courseCards(); track course.id) {
            <app-student-course-card
              [course]="course"
              view="summary"
              [enterLabel]="'courses.list.student.enterFormal' | t"
              (opened)="openCourse($event)"
              (openRoadmap)="openRoadmap($event)"
            />
          }
        </div>
      }
    </section>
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
            <generic-empty-state [description]="'homeSummary.loadError' | t" />
            <generic-button variant="ghost" size="sm" (click)="attempts.reload()">
              {{ 'homeSummary.retry' | t }}
            </generic-button>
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
                    [clickable]="attemptNeedsNavigation(attempt)"
                    (itemClick)="openAttempt(attempt)"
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
                    [clickable]="attemptNeedsNavigation(attempt)"
                    (itemClick)="openAttempt(attempt)"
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
  private readonly stats = inject(CourseStudentStatsService).statsByCourse;
  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  protected readonly visibleCourses = computed(() => this.cohorts().slice(0, 3));
  protected readonly courseCards = computed(() =>
    this.cohorts().map(cohort => toStudentCourse(cohort, this.stats().get(cohort.id))),
  );

  // Quiet: the results card shows its own error with a retry.
  protected readonly attempts = inject(MyAttemptsService).resource(
    () => ({
      page: 0,
      size: 10,
      search: '',
      status: '',
      type: '',
    }),
    skipErrorToast,
  );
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

  protected attemptRoute(attempt: MyAttempt): string | undefined {
    const action = myAttemptAction(attempt);
    return action?.queryParams ? undefined : (action?.url ?? '/attempts');
  }

  protected attemptNeedsNavigation(attempt: MyAttempt): boolean {
    return myAttemptAction(attempt)?.queryParams !== undefined;
  }

  protected openAttempt(attempt: MyAttempt): void {
    const action = myAttemptAction(attempt);
    if (!action) return;

    if (!action.queryParams) {
      void this.router.navigateByUrl(action.url);
      return;
    }

    const urlTree = this.router.createUrlTree(['/', ...action.url.split('/').filter(Boolean)], {
      queryParams: action.queryParams,
    });
    void this.router.navigateByUrl(urlTree);
  }

  protected openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId, 'general']);
  }

  protected openRoadmap(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }
}
