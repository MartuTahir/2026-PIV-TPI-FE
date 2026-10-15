import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { COHORT_ROSTER_ENDPOINT, RosterStudent } from '../../courses/data-access/roster.models';
import { paginateAll } from './paginate-all';
import { AttemptStatus, CourseAttempt, StudentInfo } from './student-attempts.models';

interface AttemptPayload {
  content?: CourseAttempt[];
  data?: CourseAttempt[];
}

/**
 * Joins enrollments with the cohort roster into a student directory.
 * The roster carries no `studentId` and the legajo (`studentNumber`) is null
 * on legacy rows of both sources, so the join key is the institutional email
 * (normalized to lowercase and trimmed). Only enrollments of `courseId` are
 * kept; when a student has several, the most recently created wins. Students
 * with no roster match keep the enrollment email (or an empty `fullName`
 * when there is none) so the view can fall back to email or identifier.
 */
export function buildStudentDirectory(
  enrollments: EnrollmentResponse[],
  roster: RosterStudent[],
  courseId: string,
): Map<string, StudentInfo> {
  const latestByStudent = new Map<string, EnrollmentResponse>();
  for (const enrollment of enrollments) {
    if (enrollment.courseCohortId !== courseId) {
      continue;
    }
    const current = latestByStudent.get(enrollment.studentId);
    if (!current || compareCreatedAt(enrollment.createdAt, current.createdAt) > 0) {
      latestByStudent.set(enrollment.studentId, enrollment);
    }
  }

  const rosterByEmail = new Map<string, RosterStudent>();
  for (const row of roster) {
    const key = normalizeEmail(row.institutionalEmail);
    if (!key || rosterByEmail.has(key)) {
      continue;
    }
    rosterByEmail.set(key, row);
  }

  const directory = new Map<string, StudentInfo>();
  for (const [studentId, enrollment] of latestByStudent) {
    const enrollmentEmail = enrollment.institutionalEmail?.trim() ?? '';
    const row =
      enrollmentEmail !== '' ? rosterByEmail.get(normalizeEmail(enrollmentEmail)) : undefined;
    const firstName = row?.firstName?.trim() ?? '';
    const lastName = row?.lastName?.trim() ?? '';
    const displayName = `${firstName} ${lastName}`.trim();
    const rosterEmail = row?.institutionalEmail?.trim() ?? '';
    const resolvedEmail = enrollmentEmail !== '' ? enrollmentEmail : rosterEmail;
    const fullName = displayName !== '' ? displayName : resolvedEmail;
    const enrollmentNumber = enrollment.studentNumber?.trim() ?? '';
    const rosterNumber = row?.studentNumber?.trim() ?? '';
    const resolvedNumber = enrollmentNumber !== '' ? enrollmentNumber : rosterNumber;
    directory.set(studentId, {
      studentId,
      fullName,
      studentNumber: resolvedNumber !== '' ? resolvedNumber : null,
      email: resolvedEmail !== '' ? resolvedEmail : null,
    });
  }
  return directory;
}

function normalizeEmail(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? '';
}

function compareCreatedAt(next: string, current: string): number {
  const nextTime = Date.parse(next);
  const currentTime = Date.parse(current);
  if (Number.isNaN(nextTime) || Number.isNaN(currentTime)) {
    return next.localeCompare(current);
  }
  return nextTime - currentTime;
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
   * Loads the student directory of a course by joining enrollments with the
   * roster on the institutional email. Each source degrades to an empty list
   * on failure, so the attempts table is never blocked when Courses is
   * unavailable.
   */
  getCourseStudents(courseId: string): Observable<Map<string, StudentInfo>> {
    const encoded = encodeURIComponent(courseId);
    const enrollments$ = paginateAll<EnrollmentResponse>(
      this.httpService,
      `/course/course-cohorts/${encoded}/enrollments`,
    ).pipe(catchError(() => of([] as EnrollmentResponse[])));
    const roster$ = paginateAll<RosterStudent>(
      this.httpService,
      COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encoded),
    ).pipe(catchError(() => of([] as RosterStudent[])));
    return forkJoin({ enrollments: enrollments$, roster: roster$ }).pipe(
      map(({ enrollments, roster }) => buildStudentDirectory(enrollments, roster, courseId)),
    );
  }
}
