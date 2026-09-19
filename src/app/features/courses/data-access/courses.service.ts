import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Course, CreateCoursePayload } from './courses.models';

/**
 * Service to manage courses.
 */
@Injectable({ providedIn: 'root' })
export class CoursesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /**
   * Get all courses.
   * @returns Observable of courses
   */
  getAll(): Observable<Course[]> {
    return this.http.get<Course[]>(`${this.apiUrl}/api/v1/courses`);
  }

  /**
   * Get a course by its ID.
   * @param id The course ID
   * @returns Observable of the course
   */
  getById(id: string): Observable<Course> {
    return this.http.get<Course>(`${this.apiUrl}/api/v1/courses/${id}`);
  }

  /**
   * Create a new course.
   * @param payload The creation payload
   * @returns Observable of the created course
   */
  create(payload: CreateCoursePayload): Observable<Course> {
    return this.http.post<Course>(`${this.apiUrl}/api/v1/courses`, payload);
  }

  /**
   * Archive a course.
   * @param id The course ID
   * @returns Observable of the archive action
   */
  archive(id: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/v1/courses/${id}/archive`, {});
  }
}
