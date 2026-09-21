import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from './course-base.models';

/**
 * Example data-access service for the Courses feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class CoursesService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Example reactive query using httpResource. Replace '/v1/courses'
   * with the real endpoint when it exists.
   */
  readonly items = this.httpService.resource<unknown[]>(() => '/v1/courses');

  /** Retrieves the active Institution used to create Course Bases. */
  getInstitutionByName(name: string): Observable<InstitutionResponse> {
    return this.httpService.get<InstitutionResponse>('/course/institution', { params: { name } });
  }

  /** Creates a Course Base in the courses microservice. */
  createCourseBase(payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    // ponytail: JSON text bypasses the global snake_case conversion until both API contracts agree.
    return this.httpService.post<CourseBaseResponse, string>(
      '/course/course-base',
      JSON.stringify(payload),
      { headers: { 'Content-Type': 'application/json' } },
    );
  }
}
