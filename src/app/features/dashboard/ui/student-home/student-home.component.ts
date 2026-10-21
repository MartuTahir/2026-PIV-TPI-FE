import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericListItem,
  GenericProgress,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CourseStatsService } from '../../../accounting/data-access/course-stats.service';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { MyAttempt, myAttemptAction } from '../../../challenges/data-access/my-attempts.models';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { toRecentCourseCard } from '../../data-access/dashboard-home.models';
import { HomeAttendanceRowComponent } from '../home-attendance-row/home-attendance-row.component';
import {
  GenericCourseCardComponent,
  GenericCourseCardData,
} from '../generic-course-card/generic-course-card.component';
import { DashboardSectionComponent } from '../dashboard-section/dashboard-section.component';
import { DashboardPreferencesComponent } from '../dashboard-preferences/dashboard-preferences.component';
import { DashboardPreferencesService } from '../../data-access/dashboard-preferences.service';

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
    GenericIcon,
    GenericListItem,
    GenericProgress,
    GenericSkeleton,
    GenericTitle,
    HomeAttendanceRowComponent,
    GenericCourseCardComponent,
    DashboardSectionComponent,
    DashboardPreferencesComponent,
    TPipe,
  ],
  template: `
    <div class="home-container">
      <!-- Preferences button in header -->
      <div class="home-header">
        <div class="home-header-content"></div>
        <div class="home-header-actions">
          <a genericButton variant="ghost" size="sm" routerLink="/courses">
            {{ 'dashboard.viewCourses' | t }}
          </a>
          <generic-button
            variant="ghost"
            size="sm"
            [attr.aria-label]="'dashboard.preferences.title' | t"
            (click)="showPreferences.set(!showPreferences())"
          >
            <generic-icon name="sliders" [size]="18" />
          </generic-button>
        </div>
      </div>

      <!-- Preferences panel -->
      @if (showPreferences()) {
        <div class="preferences-panel">
          <app-dashboard-preferences (outsideClick)="showPreferences.set(false)" />
        </div>
      }

      @if (showRecentCourses()) {
        <app-dashboard-section
          [title]="'dashboard.recentCourses.title' | t"
          [subtitle]="'dashboard.recentCourses.subtitle' | t"
          [headingId]="'recent-courses-heading'"
          [viewAllLink]="['/courses']"
          [viewAllLabel]="'dashboard.viewCourses' | t"
          [maxHeight]="480"
          [hasScroll]="true"
        >
          <div class="courses-grid" role="list">
            @for (course of courseCards(); track course.id) {
              <app-generic-course-card
                role="listitem"
                [course]="course"
                [compact]="false"
                (opened)="openCourse($event)"
                (openRoadmap)="openRoadmap($event)"
              />
            }
          </div>
        </app-dashboard-section>
      }

      @if (showAttendance()) {
        <app-dashboard-section
          [title]="'homeSummary.student.attendanceTitle' | t"
          [headingId]="'my-attendance-heading'"
          [viewAllLink]="['/courses']"
          [viewAllLabel]="'dashboard.viewCourses' | t"
          [maxHeight]="prefs().attendanceMaxRows * 72"
          [hasScroll]="visibleAttendanceCourses().length > prefs().attendanceMaxRows"
        >
          @if (visibleAttendanceCourses().length === 0) {
            <generic-empty-state
              [description]="'homeSummary.student.noCourses' | t"
              class="empty-state"
            />
          } @else {
            <ul class="rows" role="list">
              @for (course of visibleAttendanceCourses(); track course.id) {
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
        </app-dashboard-section>
      }

      @if (showAttempts()) {
        <app-dashboard-section
          [title]="'homeSummary.student.resultsTitle' | t"
          [headingId]="'my-results-heading'"
          [viewAllLink]="['/attempts']"
          [viewAllLabel]="'homeSummary.student.viewAttempts' | t"
          [maxHeight]="prefs().attemptsMaxRows * 72"
          [hasScroll]="completed().length + inProgress().length > prefs().attemptsMaxRows"
        >
          @if (attempts.isLoading()) {
            <generic-skeleton variant="text" [lines]="3" class="skeleton" />
          } @else if (attempts.error()) {
            <generic-empty-state
              [description]="'homeSummary.unavailable' | t"
              class="empty-state"
            />
          } @else if (completed().length === 0 && inProgress().length === 0) {
            <generic-empty-state
              [description]="'homeSummary.student.noAttempts' | t"
              class="empty-state"
            />
          } @else {
            <ul class="rows" role="list">
              @for (attempt of displayedCompleted(); track attempt.detail.attemptId) {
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
              @if (displayedInProgress()[0]; as attempt) {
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
            <p class="caption">{{ 'homeSummary.student.scoreNote' | t }}</p>
          }
        </app-dashboard-section>
      }

      @if (!showRecentCourses() && !showAttendance() && !showAttempts()) {
        <generic-card padding="md" class="empty-home">
          <generic-empty-state
            [title]="'dashboard.preferences.emptyTitle' | t"
            [description]="'dashboard.preferences.emptyDescription' | t"
          />
        </generic-card>
      }
    </div>
  `,
  styleUrl: './student-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentHomeComponent {
  private readonly router = inject(Router);
  private readonly stats = inject(CourseStatsService).statsByCourse;
  private readonly prefsService = inject(DashboardPreferencesService);

  readonly cohorts = input.required<readonly CourseCohortItem[]>();

  protected readonly showPreferences = signal(false);

  protected readonly prefs = this.prefsService.preferences;
  protected readonly showRecentCourses = computed(() =>
    this.prefs().visibleSections.includes('recentCourses'),
  );
  protected readonly showAttendance = computed(() =>
    this.prefs().visibleSections.includes('attendance'),
  );
  protected readonly showAttempts = computed(() =>
    this.prefs().visibleSections.includes('attempts'),
  );

  protected readonly recentCourseData = computed(() =>
    this.cohorts().map(cohort => toRecentCourseCard(cohort, this.stats().get(cohort.id) ?? null)),
  );

  protected readonly courseCards = computed<GenericCourseCardData[]>(() =>
    this.recentCourseData().map(card => ({
      id: card.cohortId,
      name: card.name,
      period: card.period,
      stats: card.stats ?? undefined,
      variant: 'student' as const,
    })),
  );

  protected readonly visibleAttendanceCourses = computed(() =>
    this.cohorts().slice(0, this.prefs().attendanceMaxRows + 2),
  );

  protected readonly visibleAttemptsCount = computed(() => this.prefs().attemptsMaxRows);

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

  protected readonly displayedCompleted = computed(() =>
    this.completed().slice(0, this.visibleAttemptsCount()),
  );

  protected readonly displayedInProgress = computed(() =>
    this.inProgress().slice(
      0,
      Math.max(0, this.visibleAttemptsCount() - this.displayedCompleted().length),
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
