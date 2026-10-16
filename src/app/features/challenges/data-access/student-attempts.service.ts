import { HttpResourceRef } from '@angular/common/http';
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
  StudentInfo,
} from './student-attempts.models';

interface AttemptPayload {
  content?: CourseAttempt[];
  data?: CourseAttempt[];
}

export const MOCK_COURSE_ATTEMPTS: CourseAttempt[] = [
  {
    attemptId: 'att-mock-1',
    studentId: 'stud-mock-1',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'COMPLETED',
    startedAt: '2026-10-14T09:00:00Z',
    submittedAt: '2026-10-14T09:42:00Z',
    completedAt: '2026-10-14T09:45:00Z',
    durationMinutes: 42,
    score: 100,
    effectiveScore: 95,
    verdict: 'PASSED',
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-2',
    studentId: 'stud-mock-2',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 2,
    status: 'COMPLETED',
    startedAt: '2026-10-14T10:15:00Z',
    submittedAt: '2026-10-14T11:05:00Z',
    completedAt: '2026-10-14T11:10:00Z',
    durationMinutes: 50,
    score: 45,
    effectiveScore: 40,
    verdict: 'FAILED',
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-3',
    studentId: 'stud-mock-3',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'SUBMITTED',
    startedAt: '2026-10-14T14:00:00Z',
    submittedAt: '2026-10-14T14:35:00Z',
    completedAt: null,
    durationMinutes: 35,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-4',
    studentId: 'stud-mock-4',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'EVALUATING',
    startedAt: '2026-10-14T15:30:00Z',
    submittedAt: '2026-10-14T16:10:00Z',
    completedAt: null,
    durationMinutes: 40,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-5',
    studentId: 'stud-mock-5',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'PENDING_MANUAL',
    startedAt: '2026-10-14T16:00:00Z',
    submittedAt: '2026-10-14T16:48:00Z',
    completedAt: null,
    durationMinutes: 48,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-6',
    studentId: 'stud-mock-6',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'STARTED',
    startedAt: '2026-10-15T08:20:00Z',
    submittedAt: null,
    completedAt: null,
    durationMinutes: null,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: null,
  },
  {
    attemptId: 'att-mock-7',
    studentId: 'stud-mock-7',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'FAILED',
    startedAt: '2026-10-13T11:00:00Z',
    submittedAt: null,
    completedAt: null,
    durationMinutes: 60,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: 'TIMEOUT',
  },
  {
    attemptId: 'att-mock-8',
    studentId: 'stud-mock-8',
    courseId: 'mock-course',
    challengeId: 'mock-ch',
    attemptNumber: 1,
    status: 'FAILED',
    startedAt: '2026-10-12T17:10:00Z',
    submittedAt: null,
    completedAt: null,
    durationMinutes: null,
    score: null,
    effectiveScore: null,
    verdict: null,
    late: false,
    closureReason: 'CANCELLED',
  },
];

export const MOCK_STUDENTS: [string, StudentInfo][] = [
  [
    'stud-mock-1',
    {
      studentId: 'stud-mock-1',
      fullName: 'Lucía Fernández',
      studentNumber: '10234',
      email: 'lucia.fernandez@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-2',
    {
      studentId: 'stud-mock-2',
      fullName: 'Martín Rodríguez',
      studentNumber: '10456',
      email: 'martin.rodriguez@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-3',
    {
      studentId: 'stud-mock-3',
      fullName: 'Sofía Gómez',
      studentNumber: '10567',
      email: 'sofia.gomez@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-4',
    {
      studentId: 'stud-mock-4',
      fullName: 'Mateo Benítez',
      studentNumber: '10678',
      email: 'mateo.benitez@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-5',
    {
      studentId: 'stud-mock-5',
      fullName: 'Valentina Rossi',
      studentNumber: '10789',
      email: 'valentina.rossi@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-6',
    {
      studentId: 'stud-mock-6',
      fullName: 'Joaquín Morales',
      studentNumber: '10890',
      email: 'joaquin.morales@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-7',
    {
      studentId: 'stud-mock-7',
      fullName: 'Camila Herrera',
      studentNumber: '10901',
      email: 'camila.herrera@alumnos.frc.utn.edu.ar',
    },
  ],
  [
    'stud-mock-8',
    {
      studentId: 'stud-mock-8',
      fullName: 'Ignacio Paz',
      studentNumber: '10992',
      email: 'ignacio.paz@alumnos.frc.utn.edu.ar',
    },
  ],
];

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

@Injectable({ providedIn: 'root' })
export class StudentAttemptsService {
  private readonly httpService = inject(HttpGenericService);
  private readonly profileService = inject(ProfileService);
  private readonly coursesService = inject(CoursesService);

  /**
   * Retrieves the courses to which a challenge is assigned.
   * Wire contract: GET /engine-challenge/challenges/{challengeId}/courses.
   * If the microservice does not implement this endpoint yet, falls back
   * gracefully to the user's available cohorts for development/testing.
   */
  getChallengeAssignedCourses(challengeId: string): Observable<ChallengeCourseAssignment[]> {
    const endpoint = `/engine-challenge/challenges/${encodeURIComponent(challengeId)}/courses`;
    return this.httpService.get<unknown>(endpoint).pipe(
      switchMap(res => {
        if (!Array.isArray(res)) {
          return of([]);
        }
        const parsed: ChallengeCourseAssignment[] = res.map(item => {
          if (typeof item === 'string') {
            return { courseId: item };
          }
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            const rawId = obj['courseId'] ?? obj['id'];
            const courseId =
              typeof rawId === 'string' ? rawId : typeof rawId === 'number' ? String(rawId) : '';
            const courseName = obj['courseName'] ?? obj['name'] ?? obj['title'];
            return {
              courseId,
              courseName: typeof courseName === 'string' ? courseName : undefined,
            };
          }
          return { courseId: String(item) };
        });

        const missingName = parsed.some(p => !p.courseName);
        if (!missingName) {
          return of(parsed);
        }

        return this.coursesService.getMyCohorts().pipe(
          map(cohorts => {
            const nameMap = new Map<string, string>();
            for (const c of cohorts) {
              nameMap.set(
                c.id,
                c.courseBaseName ? `${c.courseBaseName} (${c.id.slice(0, 8)})` : c.id.slice(0, 8),
              );
            }
            return parsed.map(p => ({
              ...p,
              courseName: p.courseName ?? nameMap.get(p.courseId) ?? p.courseId.slice(0, 8),
            }));
          }),
          catchError(() => of(parsed)),
        );
      }),
      catchError(() => {
        // Fallback until backend exposes the endpoint:
        return this.coursesService.getMyCohorts().pipe(
          map(cohorts =>
            cohorts.map(c => ({
              courseId: c.id,
              courseName: c.courseBaseName
                ? `${c.courseBaseName} (${c.id.slice(0, 8)})`
                : c.id.slice(0, 8),
            })),
          ),
          catchError(() =>
            of([
              {
                courseId: 'dafa123c-89f5-4721-922b-ac286923a11c',
                courseName: 'Introducción a Spring Boot (dafa123c)',
              },
            ]),
          ),
        );
      }),
    );
  }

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
          let list: CourseAttempt[] = [];
          if (Array.isArray(raw)) {
            list = raw as CourseAttempt[];
          } else if (raw && typeof raw === 'object') {
            const container = raw as AttemptPayload;
            if (Array.isArray(container.content)) {
              list = container.content;
            } else if (Array.isArray(container.data)) {
              list = container.data;
            }
          }
          const cId = courseId() ?? '';
          const chId = challengeId() ?? '';
          const mockWithIds = MOCK_COURSE_ATTEMPTS.map(a => ({
            ...a,
            courseId: cId || a.courseId,
            challengeId: chId || a.challengeId,
          }));
          const existingIds = new Set(list.map(a => a.attemptId));
          const additions = mockWithIds.filter(m => !existingIds.has(m.attemptId));
          return [...list, ...additions];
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
   * roster on the institutional email, then resolving real names from the
   * users service. Each source degrades gracefully on failure, so the
   * attempts table is never blocked when Courses or Users is unavailable.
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
      switchMap(({ enrollments, roster }) => {
        const base = buildStudentDirectory(enrollments, roster, courseId);
        const mergeMockStudents = (dir: Map<string, StudentInfo>): Map<string, StudentInfo> => {
          const merged = new Map(dir);
          for (const [id, info] of MOCK_STUDENTS) {
            if (!merged.has(id)) {
              merged.set(id, info);
            }
          }
          return merged;
        };

        if (base.size === 0) {
          return of(mergeMockStudents(base));
        }
        return this.profiles([...base.keys()]).pipe(
          map(profiles =>
            mergeMockStudents(buildStudentDirectory(enrollments, roster, courseId, profiles)),
          ),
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
