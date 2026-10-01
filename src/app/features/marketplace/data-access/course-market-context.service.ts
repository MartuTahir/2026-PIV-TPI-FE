import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { CoursesService } from '../../courses/data-access/courses.service';

/**
 * Course-cohort the user is browsing in the course market (vitrina, auctions,
 * collaborative goals), to show its name in the hub header.
 */
@Injectable({ providedIn: 'root' })
export class CourseMarketContextService {
  private readonly courses = inject(CoursesService);

  /**
   * Reactive query for the cohort of `courseId()`; idle while there is no id.
   * `getCohortById` already falls back to `course-cohorts/me`, which answers
   * every role. Must be called in an injection context (a field initializer).
   */
  cohortResource(courseId: () => string | undefined): ResourceRef<CourseCohortDetail | undefined> {
    return rxResource({
      params: () => {
        const id = courseId();
        return id !== undefined && id !== '' ? id : undefined;
      },
      stream: ({ params }) => this.courses.getCohortById(params),
    });
  }
}
