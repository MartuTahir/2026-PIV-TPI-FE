import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  toArray,
} from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { PublicProfile } from '../../../core/models/auth.model';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { COHORT_ROSTER_ENDPOINT, RosterStudent } from '../../courses/data-access/roster.models';
import { CoursesService } from '../../courses/data-access/courses.service';
import { ProfileService } from '../../profile/data-access/profile.service';
import { paginateAll } from './paginate-all';
import {
  AttemptStatus,
  ChallengeCourseAssignment,
  CourseAttempt,
  RoadmapChallengeCourseDto,
  StudentInfo,
} from './student-attempts.models';

interface AttemptPayload {
  content?: CourseAttempt[];
  data?: CourseAttempt[];
  totalElements?: number;
  page?: { totalElements?: number } | number;
  pagination?: { totalItems?: number };
}

/** Server-side page, filter and search of the course attempts query. */
export interface AttemptsQuery {
  /** Zero-based page. */
  page: () => number;
  size: () => number;
  /** UI status category; `'ALL'` sends no filter. */
  filter?: () => string;
  /** Free text over the student name or legajo; blank sends no search. */
  search?: () => string;
}

/**
 * One page of course attempts. `totalElements` is null when the backend
 * answered with the whole list instead of a page, so the view knows it still
 * has to filter and slice it on its own.
 */
export interface CourseAttemptsPage {
  items: CourseAttempt[];
  totalElements: number | null;
}

/**
 * Reads the attempts response in any of the shapes the backend may answer
 * with: a bare array (no pagination), a flat Spring page, a nested Spring
 * `PagedModel`, or the `PaginatedResponse` envelope.
 */
export function parseAttemptsPage(raw: unknown): CourseAttemptsPage {
  if (Array.isArray(raw)) {
    return { items: raw as CourseAttempt[], totalElements: null };
  }
  if (!raw || typeof raw !== 'object') {
    return { items: [], totalElements: null };
  }
  const container = raw as AttemptPayload;
  let items: CourseAttempt[] = [];
  if (Array.isArray(container.content)) {
    items = container.content;
  } else if (Array.isArray(container.data)) {
    items = container.data;
  }
  const nested = typeof container.page === 'object' ? container.page.totalElements : undefined;
  const total = container.totalElements ?? nested ?? container.pagination?.totalItems;
  const valid = typeof total === 'number' && Number.isInteger(total) && total >= 0;
  return { items, totalElements: valid ? total : null };
}

/**
 * Joins enrollments with the cohort roster into a student directory.
 * The roster carries no `studentId` and the legajo (`studentNumber`) is null
 * on legacy rows of both sources, so the join key is the institutional email
 * (normalized to lowercase and trimmed). Only enrollments of `courseId` are
 * kept; when a student has several, the most recently created wins. Names
 * resolve from the roster first and from the given user profiles second;
 * students with neither keep the enrollment email (or an empty `fullName`
 * when there is none) so the view can fall back to email or identifier.
 */
export function buildStudentDirectory(
  enrollments: EnrollmentResponse[],
  roster: RosterStudent[],
  courseId: string,
  profiles: Map<string, PublicProfile | null> = new Map<string, PublicProfile | null>(),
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
    const profile = profiles.get(studentId);
    const profileFirst = (profile?.firstNames ?? '').trim();
    const profileLast = (profile?.lastNames ?? '').trim();
    const profileName = `${profileFirst} ${profileLast}`.trim();
    const rosterEmail = row?.institutionalEmail?.trim() ?? '';
    const resolvedEmail = enrollmentEmail !== '' ? enrollmentEmail : rosterEmail;
    const resolvedName = displayName !== '' ? displayName : profileName;
    const fullName = resolvedName !== '' ? resolvedName : resolvedEmail;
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

/**
 * Reads a course identifier from a roadmap assignment item, accepting a bare
 * string id or an object in either casing (`courseId` after the case converter,
 * raw `course_id` otherwise). Returns an empty string when nothing is present.
 */
function extractCourseId(item: unknown): string {
  if (typeof item === 'string') {
    return item;
  }
  if (item && typeof item === 'object') {
    const dto = item as RoadmapChallengeCourseDto;
    const rawId = dto.courseId ?? dto.course_id;
    return typeof rawId === 'string' ? rawId : '';
  }
  return '';
}

/** Student directory of a course plus which of its sources could not be queried. */
export interface CourseStudentsResult {
  directory: Map<string, StudentInfo>;
  /** The enrollments query failed, so the directory may lack students. */
  enrollmentsFailed: boolean;
  /** The roster query failed, so names may be missing. */
  rosterFailed: boolean;
}

@Injectable({ providedIn: 'root' })
export class StudentAttemptsService {
  private readonly httpService = inject(HttpGenericService);
  private readonly profileService = inject(ProfileService);
  private readonly coursesService = inject(CoursesService);

  /**
   * Retrieves the courses to which a challenge is assigned.
   *
   * Wire contract: GET /roadmap/challenges/{challengeId}/courses (tpi-roadmap).
   * An empty array means the challenge is not assigned to any node yet, and it
   * is deliberately surfaced as-is instead of falling back to the user's
   * cohorts, so the view can show its empty state. Names are enriched on a
   * best-effort basis from the user's cohorts: when Courses is unavailable the
   * assignments survive without a courseName so the view falls back cleanly. Roadmap failures remain
   * errors so the view never mistakes an outage for an unassigned challenge.
   */
  getChallengeAssignedCourses(challengeId: string): Observable<ChallengeCourseAssignment[]> {
    const encodedId = encodeURIComponent(challengeId);
    return this.httpService.get<unknown>(`/roadmap/challenges/${encodedId}/courses`).pipe(
      switchMap(res => {
        if (!Array.isArray(res)) {
          throw new Error('Invalid challenge course assignments response');
        }

        const parsed: ChallengeCourseAssignment[] = [];
        for (const item of res) {
          const courseId = extractCourseId(item);
          if (courseId !== '') {
            parsed.push({ courseId });
          }
        }

        if (parsed.length === 0) {
          return of<ChallengeCourseAssignment[]>(parsed);
        }

        return this.coursesService.getMyCohorts().pipe(
          map(cohorts => {
            const nameMap = new Map<string, string>();
            for (const cohort of cohorts) {
              const baseName = cohort.courseBaseName?.trim();
              if (baseName) {
                nameMap.set(cohort.id, baseName);
              }
            }
            return parsed.map(assignment => {
              const courseName = nameMap.get(assignment.courseId);
              return courseName ? { ...assignment, courseName } : assignment;
            });
          }),
          // Courses unavailable: keep the assignments without courseName so the view falls back cleanly.
          catchError(() => of<ChallengeCourseAssignment[]>(parsed)),
        );
      }),
    );
  }

  /**
   * Declarative resource to fetch one page of attempts for a challenge in a
   * course. Page, size, status filter and search travel as query params so the
   * backend pages the collection instead of the view holding every attempt.
   * Tracks signal reads for courseId, challengeId and every query signal.
   */
  getAttemptsResource(
    courseId: () => string | undefined,
    challengeId: () => string | undefined,
    query: AttemptsQuery,
    context?: HttpContext,
  ): HttpResourceRef<CourseAttemptsPage | undefined> {
    return this.httpService.resource<CourseAttemptsPage>(
      () => {
        const cId = courseId();
        const chId = challengeId();
        if (!cId || !chId) {
          return undefined;
        }

        const params = new URLSearchParams();
        params.set('page', String(query.page()));
        params.set('size', String(query.size()));
        const filter = query.filter?.();
        if (filter && filter !== 'ALL') {
          params.set('filter', filter);
        }
        const search = query.search?.().trim();
        if (search) {
          params.set('search', search);
        }

        const endpoint = `/engine-challenge/courses/${encodeURIComponent(cId)}/challenges/${encodeURIComponent(chId)}/attempts`;
        return { url: `${endpoint}?${params.toString()}`, context };
      },
      { parse: parseAttemptsPage },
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
   * roster on the institutional email, then resolving real names from the
   * users service. Each source degrades gracefully on failure, so the
   * attempts table is never blocked when Courses or Users is unavailable, but a
   * failed enrollments or roster query is reported in the result instead of being
   * mistaken for a course with no students.
   */
  getCourseStudents(courseId: string): Observable<CourseStudentsResult> {
    const encoded = encodeURIComponent(courseId);
    const enrollments$ = paginateAll<EnrollmentResponse>(
      this.httpService,
      `/course/course-cohorts/${encoded}/enrollments`,
    ).pipe(
      map(rows => ({ rows, failed: false })),
      catchError(() => of({ rows: [] as EnrollmentResponse[], failed: true })),
    );
    const roster$ = paginateAll<RosterStudent>(
      this.httpService,
      COHORT_ROSTER_ENDPOINT.replace('{cohortId}', encoded),
    ).pipe(
      map(rows => ({ rows, failed: false })),
      catchError(() => of({ rows: [] as RosterStudent[], failed: true })),
    );
    return forkJoin({ enrollments: enrollments$, roster: roster$ }).pipe(
      switchMap(({ enrollments, roster }) => {
        const failures = {
          enrollmentsFailed: enrollments.failed,
          rosterFailed: roster.failed,
        };
        const base = buildStudentDirectory(enrollments.rows, roster.rows, courseId);
        if (base.size === 0) {
          return of<CourseStudentsResult>({ directory: base, ...failures });
        }
        return this.profiles([...base.keys()]).pipe(
          map((profiles): CourseStudentsResult => ({
            directory: buildStudentDirectory(enrollments.rows, roster.rows, courseId, profiles),
            ...failures,
          })),
        );
      }),
    );
  }

  /**
   * Resolves public profiles with bounded concurrency. A failing lookup
   * degrades to null so one unknown student never blocks the rest.
   */
  private profiles(studentIds: string[]): Observable<Map<string, PublicProfile | null>> {
    return from(studentIds).pipe(
      mergeMap(
        studentId =>
          this.profileService.getPublicProfile(studentId).pipe(
            map((profile): [string, PublicProfile | null] => [studentId, profile]),
            catchError((): Observable<[string, PublicProfile | null]> => of([studentId, null])),
          ),
        4,
      ),
      toArray(),
      map(entries => new Map<string, PublicProfile | null>(entries)),
    );
  }
}
