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

import { GenericButton, GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { CurrentUserIdentity } from '../../../courses/data-access/cohort-tutors.util';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CohortCardComponent } from '../../../courses/ui/cohort-card/cohort-card.component';

/** Simplified course summary card for professor home: title, description, and action buttons. */
@Component({
  selector: 'app-professor-course-summary',
  standalone: true,
  imports: [
    RouterLink,
    CohortCardComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    TPipe,
  ],
  template: `
    <section class="professor-course-summary">
      <app-cohort-card
        [cohort]="cohort()"
        [currentUser]="currentUser()"
        view="summary"
        (viewCohort)="opened.emit($event.id)"
        (openRoadmap)="roadmapOpened.emit($event.id)"
      >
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
      @if (pending.error()) {
        <generic-callout tone="danger" [title]="'homeSummary.loadError' | t">
          <generic-button variant="ghost" size="sm" (click)="pending.reload()">
            {{ 'homeSummary.retry' | t }}
          </generic-button>
        </generic-callout>
      }
    </section>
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

  // Quiet: the card shows its own callout with a retry.
  protected readonly pending = this.courses.getCohortEnrollmentsResource(
    () => this.cohort().id,
    () => 'PENDING',
    () => 0,
    () => 1,
    { quiet: true },
  );
  protected readonly pendingCount = computed(() =>
    this.pending.hasValue() ? this.pending.value().totalElements : 0,
  );

  /**
   * Students with an attendance alert, for the home's "students with an alert" stat. Quiet: a
   * failure only leaves the stat without data ("—"), never a 0 it does not know.
   */
  private readonly attendance = inject(AttendanceService).history(() => this.cohort().id, {
    quiet: true,
  });

  constructor() {
    effect(() => {
      const id = this.cohort().id;
      if (this.pending.hasValue()) {
        this.pendingChange.emit({ cohortId: id, count: this.pendingCount() });
      }
    });
    effect(() => {
      const id = this.cohort().id;
      if (this.attendance.hasValue()) {
        this.flaggedChange.emit({
          cohortId: id,
          count: this.attendance.value()?.summary.flaggedCount ?? 0,
        });
      }
    });
  }
}
