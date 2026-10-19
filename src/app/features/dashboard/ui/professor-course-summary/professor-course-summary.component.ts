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

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { HomeAttendanceRowComponent } from '../home-attendance-row/home-attendance-row.component';

/** Signals already visible in one professor's course: attendance alert and enrollment queue. */
@Component({
  selector: 'app-professor-course-summary',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericSkeleton,
    GenericTitle,
    HomeAttendanceRowComponent,
    TPipe,
  ],
  template: `
    <generic-card padding="md">
      <article>
        <div class="course-head">
          <generic-title [level]="3">{{ name() }}</generic-title>
          <a
            genericButton
            variant="ghost"
            size="sm"
            [routerLink]="['/courses', cohortId(), 'general']"
          >
            {{ 'homeSummary.openCourse' | t }}
          </a>
        </div>
        <app-home-attendance-row
          [cohortId]="cohortId()"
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
            <a [routerLink]="['/courses', cohortId(), 'participants']">
              <generic-badge [tone]="pendingCount() > 0 ? 'gold' : 'success'" size="sm">
                {{ pendingCount() }}
              </generic-badge>
            </a>
          }
        </div>
        <a class="grade-link" [routerLink]="['/courses', cohortId(), 'grades']">
          {{ 'homeSummary.professor.grades' | t }} →
        </a>
      </article>
    </generic-card>
  `,
  styleUrl: './professor-course-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorCourseSummaryComponent {
  private readonly courses = inject(CoursesService);
  readonly cohortId = input.required<string>();
  readonly name = input.required<string>();
  readonly flaggedChange = output<{ cohortId: string; count: number }>();
  readonly pendingChange = output<{ cohortId: string; count: number }>();

  protected readonly pending = this.courses.getCohortEnrollmentsResource(
    () => this.cohortId(),
    () => 'PENDING',
    () => 0,
    () => 1,
  );
  protected readonly pendingCount = computed(() =>
    this.pending.hasValue() ? this.pending.value().totalElements : 0,
  );

  constructor() {
    effect(() => {
      const id = this.cohortId();
      if (this.pending.hasValue()) {
        this.pendingChange.emit({ cohortId: id, count: this.pendingCount() });
      }
    });
  }
}
