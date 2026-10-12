import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';

/**
 * Part of Roadmap's `StudentProgress` the accounting page reads. `xpTotal` is the XP
 * accumulated in that course, not across courses. Roadmap wraps every response in
 * `ApiResponse<T>`.
 */
export interface BackendRoadmapCourseXp {
  studentId: string;
  courseId: string;
  xpTotal: number;
}

/** One student in one course, as Roadmap identifies a progress. */
export interface RoadmapStudentRef {
  courseId: string;
  studentId: string;
}

/**
 * Progress path of the Roadmap microservice, relative to `environment.apiUrl`
 * (gateway prefix `/api/roadmap`, without a version segment).
 */
export const roadmapProgressEndpoint = (courseId: string, studentId: string): string =>
  `/roadmap/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(studentId)}/progress`;

/**
 * Reads the per-course XP of a student from Roadmap (Tema 10), which owns XP and levels.
 * Allowed for the student themself, ADMIN and the course professor.
 */
@Injectable({ providedIn: 'root' })
export class RoadmapProgressApiService {
  private readonly http = inject(HttpGenericService);

  /** XP the student has accumulated in one course. */
  getCourseXp(courseId: string, studentId: string): Observable<number> {
    return this.http
      .get<ApiResponse<BackendRoadmapCourseXp>>(roadmapProgressEndpoint(courseId, studentId))
      .pipe(map(response => response.data.xpTotal));
  }

  /**
   * Signal-based query of the XP of a student in one course; skips the call while `ref`
   * returns `undefined`. Must be called in an injection context.
   */
  courseXpResource(ref: () => RoadmapStudentRef | undefined): HttpResourceRef<number | undefined> {
    return this.http.resource<number>(
      () => {
        const value = ref();
        return value ? roadmapProgressEndpoint(value.courseId, value.studentId) : undefined;
      },
      { parse: raw => (raw as ApiResponse<BackendRoadmapCourseXp>).data.xpTotal },
    );
  }
}
