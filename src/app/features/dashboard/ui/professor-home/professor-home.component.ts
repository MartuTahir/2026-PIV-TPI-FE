import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCard,
  GenericDashboard,
  GenericEmptyState,
  GenericStat,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { TPipe } from '../../../../core/i18n';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { ProfessorCourseSummaryComponent } from '../professor-course-summary/professor-course-summary.component';
import {
  GenericCourseCardComponent,
  GenericCourseCardData,
} from '../generic-course-card/generic-course-card.component';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { DashboardSectionComponent } from '../dashboard-section/dashboard-section.component';

/** Course-focused professor home; the full gradebook and attendance matrix stay in their course. */
@Component({
  selector: 'app-professor-home',
  standalone: true,
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCard,
    GenericDashboard,
    GenericEmptyState,
    GenericStat,
    GenericText,
    GenericTitle,
    ProfessorCourseSummaryComponent,
    GenericCourseCardComponent,
    DashboardSectionComponent,
    TPipe,
  ],
  template: `
    <generic-dashboard>
      <generic-stat
        icon="book"
        [label]="'homeSummary.professor.activeCourses' | t"
        [value]="totalCourses()"
      />
      <generic-stat
        icon="users"
        [label]="'homeSummary.professor.flagged' | t"
        [value]="flaggedReady() ? flaggedTotal() : '—'"
        [tone]="flaggedTotal() > 0 ? 'gold' : 'success'"
      />
      <generic-stat
        icon="clock"
        [label]="'homeSummary.professor.pending' | t"
        [value]="pendingReady() ? pendingTotal() : '—'"
      />
    </generic-dashboard>

    <app-dashboard-section
      [title]="'homeSummary.professor.coursesTitle' | t"
      [subtitle]="'homeSummary.professor.visibleHint' | t"
      [headingId]="'professor-courses-heading'"
      [viewAllLink]="['/courses']"
      [viewAllLabel]="'dashboard.viewCourses' | t"
      [maxHeight]="520"
      [hasScroll]="visibleCourses().length > 4"
    >
      @if (visibleCourses().length === 0) {
        <generic-empty-state
          [description]="'homeSummary.professor.noCourses' | t"
          class="empty-state"
        />
      } @else {
        <div class="courses-grid" role="list">
          @for (course of professorCourseCards(); track course.id) {
            <app-generic-course-card
              role="listitem"
              [course]="course"
              [compact]="false"
              (opened)="openCourse($event)"
            />
          }
        </div>
      }
    </app-dashboard-section>
  `,
  styleUrl: './professor-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorHomeComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly coursesService = inject(CoursesService);

  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly totalCourses = input.required<number>();

  protected readonly currentUser = this.auth.currentUser;
  protected readonly visibleCourses = computed(() => this.cohorts().slice(0, 8));

  private readonly flagged = signal<Record<string, number>>({});
  private readonly pending = signal<Record<string, number>>({});

  protected readonly flaggedReady = computed(() =>
    this.visibleCourses().every(course => course.id in this.flagged()),
  );

  protected readonly pendingReady = computed(() =>
    this.visibleCourses().every(course => course.id in this.pending()),
  );

  protected readonly flaggedTotal = computed(() =>
    this.visibleCourses().reduce((sum, course) => sum + (this.flagged()[course.id] ?? 0), 0),
  );

  protected readonly pendingTotal = computed(() =>
    this.visibleCourses().reduce((sum, course) => sum + (this.pending()[course.id] ?? 0), 0),
  );

  protected readonly professorCourseCards = computed<GenericCourseCardData[]>(() =>
    this.visibleCourses().map(cohort => {
      const flaggedCount = this.flagged()[cohort.id] ?? 0;
      const pendingCount = this.pending()[cohort.id] ?? 0;
      return {
        id: cohort.id,
        name: cohort.courseBaseName,
        variant: 'professor' as const,
        flaggedCount,
        pendingCount,
        actions: [
          {
            label: 'homeSummary.openCourse',
            variant: 'primary' as const,
            ariaLabel: 'homeSummary.openCourse',
            routerLink: ['/courses', cohort.id],
          },
          {
            label: 'homeSummary.professor.grades',
            variant: 'ghost' as const,
            ariaLabel: 'homeSummary.professor.grades',
            routerLink: ['/courses', cohort.id, 'grades'],
          },
        ],
      };
    }),
  );

  protected setFlagged(event: { cohortId: string; count: number }): void {
    this.flagged.update(current => ({ ...current, [event.cohortId]: event.count }));
  }

  protected setPending(event: { cohortId: string; count: number }): void {
    this.pending.update(current => ({ ...current, [event.cohortId]: event.count }));
  }

  protected openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId]);
  }
}
