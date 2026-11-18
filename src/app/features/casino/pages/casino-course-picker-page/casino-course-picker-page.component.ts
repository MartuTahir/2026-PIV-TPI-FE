import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericPageHeader,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';

/**
 * Entry of the Game Room for every role: the active courses of the person (the same
 * `course-cohorts/me` the market picker reads) that have the game room enabled. Nothing of the
 * casino is asked before a course is picked.
 */
@Component({
  selector: 'app-casino-course-picker-page',
  imports: [
    CasinoLoadErrorComponent,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPageHeader,
    GenericSkeleton,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      <generic-page-header [title]="'casino.title' | t" [subtitle]="'casino.picker.subtitle' | t" />

      @if (courses(); as list) {
        @if (list.length === 0 && hasCohorts()) {
          <generic-empty-state
            [title]="'casino.picker.noneEnabledTitle' | t"
            [description]="'casino.picker.noneEnabledDescription' | t"
          />
        } @else if (list.length === 0) {
          <generic-empty-state
            [title]="'casino.picker.emptyTitle' | t"
            [description]="'casino.picker.emptyDescription' | t"
          >
            <a genericButton action variant="primary" size="sm" routerLink="/courses">
              {{ 'casino.picker.toCourses' | t }}
            </a>
          </generic-empty-state>
        } @else {
          <ul class="grid" [attr.aria-label]="'casino.picker.region' | t">
            @for (course of list; track course.id) {
              <li>
                <generic-card [fill]="true" [stack]="true">
                  <div class="course">
                    <generic-title [level]="2">{{ course.name }}</generic-title>
                    <a
                      genericButton
                      variant="primary"
                      size="sm"
                      [routerLink]="['/game-rooms', course.id]"
                      [attr.aria-label]="'casino.picker.enterAria' | t: { name: course.name }"
                    >
                      {{ 'casino.picker.enter' | t }}
                    </a>
                  </div>
                </generic-card>
              </li>
            }
          </ul>
        }
      } @else if (error(); as failure) {
        <app-casino-load-error [error]="failure" (retry)="reload()" />
      } @else {
        <div class="grid" role="status" [attr.aria-label]="'casino.picker.loading' | t">
          @for (placeholder of [0, 1, 2]; track placeholder) {
            <generic-skeleton variant="card" aria-hidden="true" />
          }
        </div>
      }
    </section>
  `,
  styleUrl: '../casino-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoCoursePickerPageComponent {
  // shortcut: the first 100 active courses, with no pager; page it if someone ever has more.
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  /** Whether the person has any active course, with or without the game room. */
  protected readonly hasCohorts = computed(() => (this.cohorts.value()?.content.length ?? 0) > 0);

  /** Courses with the game room enabled; `undefined` until the courses arrive. */
  protected readonly courses = computed(() =>
    this.cohorts
      .value()
      ?.content.filter(cohort => cohort.casinoEnabled === true)
      .map(cohort => ({ id: cohort.id, name: cohortDisplayName(cohort) })),
  );
  protected readonly error = computed(() => this.cohorts.error());

  protected reload(): void {
    this.cohorts.reload();
  }
}
