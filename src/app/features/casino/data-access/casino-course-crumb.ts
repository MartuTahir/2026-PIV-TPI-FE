import { inject } from '@angular/core';

import { BreadcrumbService } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { CohortContextFacade } from '../../courses/data-access/cohort-context.facade';
import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../courses/data-access/courses.service';

/**
 * Binds the course crumb (and any trailing page crumb) for nested casino screens, reusing
 * already-loaded course names from the facade before fetching active cohorts.
 */
export function bindCasinoCourseCrumb(
  courseId: () => string,
  trailing: () => { label: string; path?: string } | null,
): void {
  const facade = inject(CohortContextFacade, { optional: true });
  const courses = inject(CoursesService);
  const breadcrumb = inject(BreadcrumbService);

  const knownName = (id: string): string | null => {
    const active = facade?.cohort();
    return active?.id === id ? cohortDisplayName(active) : null;
  };

  const cohorts = courses.getMyActiveCohortsResource(() => {
    const id = courseId();
    return !!id && !knownName(id);
  });

  breadcrumb.bindPageCrumbs(() => {
    const id = courseId();
    const cohort = cohorts.value()?.content.find(item => item.id === id);
    const courseLabel = knownName(id) ?? (cohort ? cohortDisplayName(cohort) : null);
    const tail = trailing();
    return [
      ...(courseLabel
        ? [{ label: courseLabel, path: `/game-rooms/${encodeURIComponent(id)}` }]
        : []),
      ...(tail ? [tail] : []),
    ];
  });
}
