import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import {
  CourseSwitcherComponent,
  SwitchableCourse,
} from '../../../../shared/ui/course-switcher/course-switcher.component';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { courseSwitcherNames } from '../accounting-page/course-switcher-names';

/**
 * "Movimientos" of a course, reached from the shell sidebar: the economy of the course under a
 * switcher of the professor's courses. The market tabs stay out (the sidebar already leads to the
 * market) and the course header takes its compact form (see the route data).
 */
@Component({
  selector: 'app-staff-movements-shell',
  imports: [CourseSwitcherComponent, RouterOutlet],
  templateUrl: './staff-movements-shell.component.html',
  styleUrl: './staff-movements-shell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffMovementsShellComponent {
  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  /** The active courses of the person, read once: switching course keeps the same list. */
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  /** The courses of the switcher, named apart when two share a subject (as the crumbs do). */
  protected readonly courses = computed((): SwitchableCourse[] => {
    const cohorts = this.cohorts.value()?.content ?? [];
    return courseSwitcherNames(
      this.i18n,
      this.regionalFormat,
      cohorts.map(cohort => ({
        courseId: cohort.id,
        courseName: cohortDisplayName(cohort),
        startDate: cohort.startDate,
        endDate: cohort.endDate,
      })),
    );
  });

  /** The course on screen as the switcher names it; a generic name while the list loads. */
  protected readonly currentName = computed(() => {
    this.i18n.lang();
    return (
      this.courses().find(course => course.id === this.courseId())?.name ??
      this.i18n.t('marketplace.misc.header.course')
    );
  });

  /** The movements of another course of the person: the same screen, that course in the URL. */
  protected switchCourse(courseId: string): void {
    const path = `/courses/${encodeURIComponent(courseId)}/market/movements`;
    void this.router.navigateByUrl(
      scopeOrganizationPath(organizationPathPrefix(this.router.url), path),
    );
  }
}
