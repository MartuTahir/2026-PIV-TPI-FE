import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCard,
  GenericDashboard,
  GenericEmptyState,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { ProfessorCourseSummaryComponent } from '../professor-course-summary/professor-course-summary.component';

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
    GenericTitle,
    ProfessorCourseSummaryComponent,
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
        [hint]="'homeSummary.professor.visibleHint' | t"
        [tone]="flaggedTotal() > 0 ? 'gold' : 'success'"
      />
      <generic-stat
        icon="clock"
        [label]="'homeSummary.professor.pending' | t"
        [value]="pendingReady() ? pendingTotal() : '—'"
        [hint]="'homeSummary.professor.visibleHint' | t"
      />
    </generic-dashboard>
    <section aria-labelledby="professor-courses-heading">
      <div class="section-head">
        <generic-title [level]="2" id="professor-courses-heading">
          {{ 'homeSummary.professor.coursesTitle' | t }}
        </generic-title>
        <a genericButton variant="ghost" size="sm" routerLink="/courses">
          {{ 'dashboard.viewCourses' | t }}
        </a>
      </div>
      @if (visibleCourses().length === 0) {
        <generic-card padding="md">
          <generic-empty-state [description]="'homeSummary.professor.noCourses' | t" />
        </generic-card>
      } @else {
        <ul class="course-grid">
          @for (course of visibleCourses(); track course.id) {
            <li>
              <app-professor-course-summary
                [cohortId]="course.id"
                [name]="course.courseBaseName"
                (flaggedChange)="setFlagged($event)"
                (pendingChange)="setPending($event)"
              />
            </li>
          }
        </ul>
      }
    </section>
  `,
  styleUrl: './professor-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorHomeComponent {
  readonly cohorts = input.required<readonly CourseCohortItem[]>();
  readonly totalCourses = input.required<number>();
  protected readonly visibleCourses = computed(() => this.cohorts().slice(0, 3));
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

  protected setFlagged(event: { cohortId: string; count: number }): void {
    this.flagged.update(current => ({ ...current, [event.cohortId]: event.count }));
  }

  protected setPending(event: { cohortId: string; count: number }): void {
    this.pending.update(current => ({ ...current, [event.cohortId]: event.count }));
  }
}
