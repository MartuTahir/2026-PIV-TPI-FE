import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { ApiResponse } from '../../../core/models/api-response.model';
import type {
  BackendStudentLevel,
  BackendStudentProgress,
} from '../../roadmap/data-access/roadmap-http/backend-roadmap.dto';
import {
  backendLevelToStudentLevel,
  backendProgressToProgress,
} from '../../roadmap/data-access/roadmap-http/roadmap-mapper';
import type { Progress, StudentLevel } from '../../roadmap/data-access/roadmap/roadmap.models';

/** Gateway prefix of the Roadmap microservice (`/api/roadmap`, no version segment). */
const ROADMAP_API_PREFIX = '/roadmap';

/** One student in one course, as the dashboards identify whose progress they show. */
export interface StudentCourseRef {
  courseId: string;
  studentId: string;
}

/** The authenticated student in one course; the level endpoint answers `me` without an id. */
export interface OwnCourseRef {
  courseId: string;
  studentId?: undefined;
}

/**
 * Progress path of one student in one course (XP, lives, streak and the status of every node).
 *
 * @param ref course and student.
 * @returns the path, relative to `environment.apiUrl`.
 */
export const studentProgressEndpoint = (ref: StudentCourseRef): string =>
  `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(ref.courseId)}/students/${encodeURIComponent(ref.studentId)}/progress`;

/**
 * Level path of a student in one course. Without `studentId` it is the authenticated student
 * (`/students/me/level`, STUDENT only); with one it is the staff read (`/students/{id}/level`).
 *
 * @param ref course and, for staff, the student.
 * @returns the path, relative to `environment.apiUrl`.
 */
export const studentLevelEndpoint = (ref: StudentCourseRef | OwnCourseRef): string =>
  `${ROADMAP_API_PREFIX}/courses/${encodeURIComponent(ref.courseId)}/students/${encodeURIComponent(ref.studentId ?? 'me')}/level`;

/**
 * Reads the progress and the level of a student in a course for the dashboards. Roadmap (Tema
 * 10) owns both, and the level already comes resolved against PAR-09: the front never computes it.
 *
 * Queries are `httpResource`s that skip the request while `ref` returns `undefined`. They must be
 * created in an injection context. They reuse the Roadmap DTOs and mappers, so a change in the
 * contract is fixed in one place.
 */
@Injectable({ providedIn: 'root' })
export class StudentProgressService {
  private readonly http = inject(HttpGenericService);

  /** XP, lives, streak and node statuses of one student in one course. */
  progressResource(ref: () => StudentCourseRef | undefined): HttpResourceRef<Progress | undefined> {
    return this.http.resource<Progress>(
      () => {
        const value = ref();
        return value ? studentProgressEndpoint(value) : undefined;
      },
      {
        parse: raw => backendProgressToProgress((raw as ApiResponse<BackendStudentProgress>).data),
      },
    );
  }

  /** Level of the student and the XP still missing for the next one. */
  levelResource(
    ref: () => StudentCourseRef | OwnCourseRef | undefined,
  ): HttpResourceRef<StudentLevel | undefined> {
    return this.http.resource<StudentLevel>(
      () => {
        const value = ref();
        return value ? studentLevelEndpoint(value) : undefined;
      },
      {
        parse: raw => backendLevelToStudentLevel((raw as ApiResponse<BackendStudentLevel>).data),
      },
    );
  }
}
