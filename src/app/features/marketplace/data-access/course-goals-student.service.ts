import { Injectable, inject } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService } from '../../../core/http';
import { GoalPageResponse } from './course-goals-manage.models';
import { GoalStudentView } from './course-goals-student.models';

/**
 * tpi-market's page size cap. The student list asks for one full page and splits it into
 * tabs on the client, because the backend status filter takes a single status and the
 * "Abiertas" tab groups three of them.
 */
export const STUDENT_GOALS_FETCH_SIZE = 100;

/**
 * Student queries for the collective goals of a course (US-9478, US-9481).
 * Never calls the contributors endpoint: students do not see who contributed nor how much (D16).
 */
@Injectable({ providedIn: 'root' })
export class CourseGoalsStudentService {
  private readonly httpService = inject(HttpGenericService);

  private goalsBasePath(courseId: string): string {
    return `/api/market/courses/${courseId}/goals`;
  }

  /**
   * Reactive query for the goals of a course, newest first. The backend leaves out drafts
   * for students.
   * @param courseId the course-cohort id; no request while it is undefined
   * @returns the first page of up to {@link STUDENT_GOALS_FETCH_SIZE} goals
   */
  list(courseId: () => string | undefined): HttpResourceRef<GoalPageResponse | undefined> {
    return this.httpService.resource<GoalPageResponse>(() => {
      const id = courseId();
      if (!id) return undefined;
      return {
        url: this.goalsBasePath(id),
        params: { page: '0', size: String(STUDENT_GOALS_FETCH_SIZE) },
      };
    });
  }

  /**
   * Reactive query for one goal as the calling student sees it, with their own contribution.
   * @param courseId the course-cohort id
   * @param goalId the goal id
   * @returns the student view of the goal
   */
  get(
    courseId: () => string | undefined,
    goalId: () => number | string | undefined,
  ): HttpResourceRef<GoalStudentView | undefined> {
    return this.httpService.resource<GoalStudentView>(() => {
      const id = courseId();
      const gid = goalId();
      return id && gid ? `${this.goalsBasePath(id)}/${gid}` : undefined;
    });
  }
}
