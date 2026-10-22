import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CurrentUserIdentity } from '../../../courses/data-access/cohort-tutors.util';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CohortCardComponent } from '../../../courses/ui/cohort-card/cohort-card.component';
import { HomeAttendanceRowComponent } from '../home-attendance-row/home-attendance-row.component';

/** Signals already visible in one professor's course: attendance alert and enrollment queue. */
@Component({
  selector: 'app-professor-course-summary',
  standalone: true,
  imports: [
    RouterLink,
    CohortCardComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericSkeleton,
    HomeAttendanceRowComponent,
    TPipe,
  ],
  template: `
    <app-cohort-card
      [cohort]="cohort()"
      [currentUser]="currentUser()"
      view="summary"
      (viewCohort)="opened.emit($event.id)"
      (openRoadmap)="roadmapOpened.emit($event.id)"
    >
      <div dashboard-body class="dashboard-summary">
        <app-home-attendance-row
          [cohortId]="cohort().id"
          [name]="'homeSummary.professor.attendance' | t"
          [isStudent]="false"
          (flaggedChange)="flaggedChange.emit($event)"
        />
        <div class="requests">
          <span>{{ 'homeSummary.professor.pendingRequests' | t }}</span>
          @if (pending.isLoading()) {
            <generic-skeleton variant="text" [lines]="1" />
          } @else if (pending.error()) {
            <span>—</span>
          } @else {
            <a [routerLink]="['/courses', cohort().id, 'participants']">
              <generic-badge [tone]="pendingCount() > 0 ? 'gold' : 'success'" size="sm">
                {{ pendingCount() }}
              </generic-badge>
            </a>
          }
        </div>
      </div>
      <div dashboard-actions class="summary-actions">
        <a genericButton variant="primary" size="sm" [routerLink]="['/courses', cohort().id]">
          {{ 'homeSummary.openCourse' | t }}
        </a>
        <a
          genericButton
          variant="ghost"
          size="sm"
          [routerLink]="['/courses', cohort().id, 'grades']"
        >
          {{ 'homeSummary.professor.grades' | t }}
        </a>
      </div>
    </app-cohort-card>
  `,
  styleUrl: './professor-course-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorCourseSummaryComponent {
  private readonly courses = inject(CoursesService);
  readonly cohort = input.required<CourseCohortItem>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly flaggedChange = output<{ cohortId: string; count: number }>();
  readonly pendingChange = output<{ cohortId: string; count: number }>();
  readonly opened = output<string>();
  readonly roadmapOpened = output<string>();

  protected readonly pending = this.courses.getCohortEnrollmentsResource(
    () => this.cohort().id,
    () => 'PENDING',
    () => 0,
    () => 1,
  );
  protected readonly pendingCount = computed(() =>
    this.pending.hasValue() ? this.pending.value().totalElements : 0,
  );

  constructor() {
    effect(() => {
      const id = this.cohort().id;
      if (this.pending.hasValue()) {
        this.pendingChange.emit({ cohortId: id, count: this.pendingCount() });
      }
    });
  }
}
