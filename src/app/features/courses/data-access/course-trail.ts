import { effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { BreadcrumbService } from '../../../core/layout/breadcrumb/breadcrumb.service';
import { I18nPort } from '../../../core/i18n';
import { CohortContextFacade } from './cohort-context.facade';
import { cohortDisplayName } from './cohort-settings.models';

/**
 * Puts a screen opened from a course (a challenge attempt) under that course in the breadcrumb,
 * `Cursos › Curso › page`, instead of the catalog routes it lives in. The course comes from the
 * `courseId` query param; without one the route crumbs stay. Call in an injection context.
 */
export function bindCourseTrail(): void {
  const courseId = inject(ActivatedRoute).snapshot.queryParamMap.get('courseId');
  if (!courseId) return;
  const i18n = inject(I18nPort);
  const course = inject(CohortContextFacade);
  effect(() => course.loadCohort(courseId));
  inject(BreadcrumbService).bindPageCrumbs(() => {
    const cohort = course.cohort();
    const courses = { label: i18n.t('navbar.items.courses'), path: '/courses' };
    return cohort?.id === courseId
      ? [courses, { label: cohortDisplayName(cohort), path: `/courses/${courseId}/general` }]
      : [courses];
  }, 'trail');
}
