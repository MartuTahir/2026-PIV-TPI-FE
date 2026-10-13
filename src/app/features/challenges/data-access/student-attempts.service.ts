import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { AttemptStatus, CourseAttempt, StudentInfo } from './student-attempts.models';

interface AttemptPayload {
  content?: CourseAttempt[];
  data?: CourseAttempt[];
}

@Injectable({ providedIn: 'root' })
export class StudentAttemptsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Declarative resource to fetch attempts for a challenge in a course.
   * Tracks signal reads for courseId, challengeId and optional status filter.
   */
  getAttemptsResource(
    courseId: () => string | undefined,
    challengeId: () => string | undefined,
    statusFilter?: () => AttemptStatus | 'ALL' | undefined,
  ): HttpResourceRef<CourseAttempt[] | undefined> {
    return this.httpService.resource<CourseAttempt[]>(
      () => {
        const cId = courseId();
        const chId = challengeId();
        if (!cId || !chId) {
          return undefined;
        }

        const params = new URLSearchParams();
        const status = statusFilter?.();
        if (status && status !== 'ALL') {
          params.set('status', status);
        }

        const query = params.toString();
        const endpoint = `/engine-challenge/courses/${encodeURIComponent(cId)}/challenges/${encodeURIComponent(chId)}/attempts`;
        return query ? `${endpoint}?${query}` : endpoint;
      },
      {
        parse: (raw: unknown): CourseAttempt[] => {
          if (Array.isArray(raw)) {
            return raw as CourseAttempt[];
          }
          if (raw && typeof raw === 'object') {
            const container = raw as AttemptPayload;
            if (Array.isArray(container.content)) {
              return container.content;
            }
            if (Array.isArray(container.data)) {
              return container.data;
            }
          }
          return [];
        },
      },
    );
  }

  /**
   * Imperative fetch for attempts with optional status filter.
   */
  getAttempts(
    courseId: string,
    challengeId: string,
    status?: AttemptStatus,
  ): Observable<CourseAttempt[]> {
    const params = new URLSearchParams();
    if (status) {
      params.set('status', status);
    }
    const query = params.toString();
    const endpoint = `/engine-challenge/courses/${encodeURIComponent(courseId)}/challenges/${encodeURIComponent(challengeId)}/attempts`;
    return this.httpService.get<CourseAttempt[]>(query ? `${endpoint}?${query}` : endpoint);
  }

  /**
   * Loads the student roster for the course.
   * Disabled network call to decouple attempts view from the users service.
   */
  getCourseStudents(_courseId: string): Observable<Map<string, StudentInfo>> {
    return of(new Map<string, StudentInfo>());
  }
}
