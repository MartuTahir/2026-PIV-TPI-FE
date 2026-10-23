import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CourseAttempt, ChallengeCourseAssignment, StudentInfo } from './student-attempts.models';
import { StudentAttemptsService, buildStudentDirectory } from './student-attempts.service';
import { EnrollmentResponse } from '../../courses/data-access/enrollment.models';
import { RosterStudent } from '../../courses/data-access/roster.models';
import { PublicProfile } from '../../../core/models/auth.model';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';

describe('StudentAttemptsService', () => {
  let service: StudentAttemptsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(StudentAttemptsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('fetches attempts with snake_case conversion and parameters', () => {
    let result: CourseAttempt[] | undefined;
    service.getAttempts('course-1', 'challenge-1', 'COMPLETED').subscribe(attempts => {
      result = attempts;
    });

    const req = http.expectOne(
      '/api/engine-challenge/courses/course-1/challenges/challenge-1/attempts?status=COMPLETED',
    );
    expect(req.request.method).toBe('GET');

    req.flush([
      {
        attempt_id: 'att-1',
        student_id: 'stud-1',
        course_id: 'course-1',
        challenge_id: 'challenge-1',
        attempt_number: 1,
        status: 'COMPLETED',
        started_at: '2026-10-10T10:00:00Z',
        submitted_at: '2026-10-10T10:30:00Z',
        completed_at: '2026-10-10T10:35:00Z',
        duration_minutes: 35,
        score: 90,
        effective_score: 85,
        verdict: 'PASSED',
        late: false,
        closure_reason: null,
      },
    ]);

    expect(result).toBeDefined();
    expect(result?.length).toBe(1);
    expect(result?.[0].attemptId).toBe('att-1');
    expect(result?.[0].durationMinutes).toBe(35);
    expect(result?.[0].effectiveScore).toBe(85);
    expect(result?.[0].verdict).toBe('PASSED');
  });

  it('resolves the assigned courses from the roadmap endpoint and enriches their names', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    service.getChallengeAssignedCourses('challenge-1').subscribe(courses => (result = courses));

    http
      .expectOne('/api/roadmap/challenges/challenge-1/courses')
      .flush([{ course_id: 'course-1', node_id: 'node-1' }]);

    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush(cohortPage([{ id: 'course-1', courseBaseName: 'Algoritmos y Estructuras de Datos' }]));

    expect(result).toEqual([
      { courseId: 'course-1', courseName: 'Algoritmos y Estructuras de Datos' },
    ]);
  });

  it('emits an empty list when the challenge is assigned to no course', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    service.getChallengeAssignedCourses('challenge-1').subscribe(courses => (result = courses));

    http.expectOne('/api/roadmap/challenges/challenge-1/courses').flush([]);

    expect(result).toEqual([]);
    // No cohort fallback is issued when the roadmap says there are no assignments.
    http.expectNone('/api/course/course-cohorts/me?page=0&size=100');
  });

  it('reports an invalid roadmap response instead of treating it as no assignments', () => {
    let failed = false;
    service.getChallengeAssignedCourses('challenge-1').subscribe({
      error: () => (failed = true),
    });

    http.expectOne('/api/roadmap/challenges/challenge-1/courses').flush({ content: [] });

    expect(failed).toBe(true);
    http.expectNone('/api/course/course-cohorts/me?page=0&size=100');
  });

  it('reads bare string ids and skips items without a course identifier', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    service.getChallengeAssignedCourses('challenge-1').subscribe(courses => (result = courses));

    http
      .expectOne('/api/roadmap/challenges/challenge-1/courses')
      .flush([{ node_id: 'node-1' }, 'course-2', { course_id: 'course-3' }]);

    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush(cohortPage([{ id: 'course-2', courseBaseName: 'Programación III' }]));

    expect(result).toEqual([
      { courseId: 'course-2', courseName: 'Programación III' },
      { courseId: 'course-3', courseName: 'course-3' },
    ]);
  });

  it('falls back to the shortened course id when the cohort is not in the user Cohorts', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    service.getChallengeAssignedCourses('challenge-1').subscribe(courses => (result = courses));

    http
      .expectOne('/api/roadmap/challenges/challenge-1/courses')
      .flush([{ course_id: 'dafa123c-89f5-4721-922b-ac286923a11c' }]);

    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush(cohortPage([{ id: 'other-course', courseBaseName: 'Otro curso' }]));

    expect(result).toEqual([
      { courseId: 'dafa123c-89f5-4721-922b-ac286923a11c', courseName: 'dafa123c' },
    ]);
  });

  it('keeps the assignments with a shortened id when the Cohorts lookup fails', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    let failed = false;
    service.getChallengeAssignedCourses('challenge-1').subscribe({
      next: courses => (result = courses),
      error: () => (failed = true),
    });

    http
      .expectOne('/api/roadmap/challenges/challenge-1/courses')
      .flush([{ course_id: '11111111-2222-3333-4444-555555555555' }]);
    http
      .expectOne('/api/course/course-cohorts/me?page=0&size=100')
      .flush({}, { status: 500, statusText: 'Server Error' });

    expect(failed).toBe(false);
    expect(result).toEqual([
      { courseId: '11111111-2222-3333-4444-555555555555', courseName: '11111111' },
    ]);
  });

  it('reports a roadmap failure instead of treating it as no assignments', () => {
    let result: ChallengeCourseAssignment[] | undefined;
    let failed = false;
    service.getChallengeAssignedCourses('challenge-1').subscribe({
      next: courses => (result = courses),
      error: () => (failed = true),
    });

    http
      .expectOne('/api/roadmap/challenges/challenge-1/courses')
      .flush({}, { status: 400, statusText: 'Bad Request' });

    expect(failed).toBe(true);
    expect(result).toBeUndefined();
    http.expectNone('/api/course/course-cohorts/me?page=0&size=100');
  });

  it('joins enrollments with the roster on the institutional email', () => {
    const directory = buildStudentDirectory(
      [
        enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' }),
        enrollment('stud-2', { institutionalEmail: 'lionel.messi@frc.utn.edu.ar' }),
      ],
      [
        roster({
          institutionalEmail: 'carlos.tevez@frc.utn.edu.ar',
          studentNumber: '10101',
          firstName: 'Carlos',
          lastName: 'Tevez',
        }),
        roster({
          institutionalEmail: 'lionel.messi@frc.utn.edu.ar',
          studentNumber: '20202',
          firstName: 'Lionel',
          lastName: 'Messi',
        }),
      ],
      'course-1',
    );

    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'Carlos Tevez',
      studentNumber: '10101',
      email: 'carlos.tevez@frc.utn.edu.ar',
    });
    expect(directory.get('stud-2')?.fullName).toBe('Lionel Messi');
  });

  it('matches emails ignoring case and surrounding whitespace', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: '  Carlos.Tevez@frc.utn.edu.ar ' })],
      [
        roster({
          institutionalEmail: 'carlos.tevez@frc.utn.edu.ar',
          firstName: 'Carlos',
          lastName: 'Tevez',
        }),
      ],
      'course-1',
    );

    expect(directory.get('stud-1')?.fullName).toBe('Carlos Tevez');
  });

  it('falls back to the email when the roster has no name', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'ana.sosa@frc.utn.edu.ar' })],
      [roster({ institutionalEmail: 'ana.sosa@frc.utn.edu.ar' })],
      'course-1',
    );

    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'ana.sosa@frc.utn.edu.ar',
      studentNumber: null,
      email: 'ana.sosa@frc.utn.edu.ar',
    });
  });

  it('keeps enrollments without email with an empty name', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { studentNumber: '10101' }), enrollment('stud-2')],
      [],
      'course-1',
    );

    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: '',
      studentNumber: '10101',
      email: null,
    });
    expect(directory.get('stud-2')).toEqual({
      studentId: 'stud-2',
      fullName: '',
      studentNumber: null,
      email: null,
    });
  });

  it('fills a missing legajo from the roster row', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'ana.sosa@frc.utn.edu.ar' })],
      [roster({ institutionalEmail: 'ana.sosa@frc.utn.edu.ar', studentNumber: '30303' })],
      'course-1',
    );

    expect(directory.get('stud-1')?.studentNumber).toBe('30303');
  });

  it('keeps the most recent enrollment when a student enrolled twice', () => {
    const directory = buildStudentDirectory(
      [
        enrollment('stud-1', {
          institutionalEmail: 'old@frc.utn.edu.ar',
          createdAt: '2026-02-10T10:00:00Z',
        }),
        enrollment('stud-1', {
          institutionalEmail: 'juana.azurduy@frc.utn.edu.ar',
          createdAt: '2026-03-10T10:00:00Z',
        }),
      ],
      [
        roster({
          institutionalEmail: 'juana.azurduy@frc.utn.edu.ar',
          firstName: 'Juana',
          lastName: 'Azurduy',
        }),
      ],
      'course-1',
    );

    expect(directory.size).toBe(1);
    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'Juana Azurduy',
      studentNumber: null,
      email: 'juana.azurduy@frc.utn.edu.ar',
    });
  });

  it('ignores enrollments from other cohorts', () => {
    const directory = buildStudentDirectory(
      [
        enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' }),
        enrollment('stud-9', {
          institutionalEmail: 'other@frc.utn.edu.ar',
          courseCohortId: 'course-9',
        }),
      ],
      [
        roster({ institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' }),
        roster({ institutionalEmail: 'other@frc.utn.edu.ar' }),
      ],
      'course-1',
    );

    expect(directory.has('stud-9')).toBe(false);
    expect(directory.size).toBe(1);
  });

  it('keeps the enrollment email when the roster is empty', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      [],
      'course-1',
    );

    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'carlos.tevez@frc.utn.edu.ar',
      studentNumber: null,
      email: 'carlos.tevez@frc.utn.edu.ar',
    });
  });

  it('resolves names from user profiles when the roster has none', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      [roster({ institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      'course-1',
      new Map([['stud-1', profile({ firstNames: 'Carlos', lastNames: 'Tevez' })]]),
    );

    expect(directory.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'Carlos Tevez',
      studentNumber: null,
      email: 'carlos.tevez@frc.utn.edu.ar',
    });
  });

  it('prefers the roster name over the user profile', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      [
        roster({
          institutionalEmail: 'carlos.tevez@frc.utn.edu.ar',
          firstName: 'Carlitos',
          lastName: 'Tevez',
        }),
      ],
      'course-1',
      new Map([['stud-1', profile({ firstNames: 'Carlos', lastNames: 'Tevez' })]]),
    );

    expect(directory.get('stud-1')?.fullName).toBe('Carlitos Tevez');
  });

  it('keeps the email when the profile lookup failed', () => {
    const directory = buildStudentDirectory(
      [enrollment('stud-1', { institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      [roster({ institutionalEmail: 'carlos.tevez@frc.utn.edu.ar' })],
      'course-1',
      new Map([['stud-1', null]]),
    );

    expect(directory.get('stud-1')?.fullName).toBe('carlos.tevez@frc.utn.edu.ar');
  });

  it('resolves the directory from the enrollments and roster endpoints', () => {
    let result: Map<string, StudentInfo> | undefined;
    service.getCourseStudents('course-1').subscribe(res => (result = res.directory));

    http.expectOne('/api/course/course-cohorts/course-1/enrollments?page=0&size=100').flush({
      content: [
        {
          id: 'enr-1',
          course_cohort_id: 'course-1',
          student_id: 'stud-1',
          student_number: null,
          institutional_email: 'carlos.tevez@frc.utn.edu.ar',
          status: 'VALIDATED',
          enrollment_type: 'ROSTER_MATCH',
          active: true,
          created_at: '2026-02-10T10:00:00Z',
        },
      ],
      page: 0,
      total_pages: 1,
    });
    http.expectOne('/api/course/course-cohorts/course-1/students?page=0&size=100').flush({
      content: [
        {
          institutional_email: 'carlos.tevez@frc.utn.edu.ar',
          student_number: null,
          first_name: null,
          last_name: null,
          status: 'ENROLLED',
        },
      ],
      page: 0,
      total_pages: 1,
    });
    http.expectOne('/api/users/profile/stud-1').flush({
      id: 'stud-1',
      first_names: 'Carlos',
      last_names: 'Tevez',
      email: null,
      legajo: null,
      account_status: null,
    });

    expect(result?.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'Carlos Tevez',
      studentNumber: null,
      email: 'carlos.tevez@frc.utn.edu.ar',
    });
  });

  it('keeps the email when the profile lookup fails, without throwing', () => {
    let result: Map<string, StudentInfo> | undefined;
    let failed = false;
    service.getCourseStudents('course-1').subscribe({
      next: res => (result = res.directory),
      error: () => (failed = true),
    });

    http.expectOne('/api/course/course-cohorts/course-1/enrollments?page=0&size=100').flush({
      content: [
        {
          id: 'enr-1',
          course_cohort_id: 'course-1',
          student_id: 'stud-1',
          student_number: null,
          institutional_email: 'carlos.tevez@frc.utn.edu.ar',
          status: 'VALIDATED',
          enrollment_type: 'ROSTER_MATCH',
          active: true,
          created_at: '2026-02-10T10:00:00Z',
        },
      ],
      page: 0,
      total_pages: 1,
    });
    http.expectOne('/api/course/course-cohorts/course-1/students?page=0&size=100').flush({
      content: [],
      page: 0,
      total_pages: 0,
    });
    http.expectOne('/api/users/profile/stud-1').flush({}, { status: 403, statusText: 'Forbidden' });

    expect(failed).toBe(false);
    expect(result?.get('stud-1')).toEqual({
      studentId: 'stud-1',
      fullName: 'carlos.tevez@frc.utn.edu.ar',
      studentNumber: null,
      email: 'carlos.tevez@frc.utn.edu.ar',
    });
  });

  it('reports both sources as failed without throwing when both fail', () => {
    let result: Map<string, StudentInfo> | undefined;
    let failed = false;
    let flags: { enrollmentsFailed: boolean; rosterFailed: boolean } | undefined;
    service.getCourseStudents('course-1').subscribe({
      next: res => {
        result = res.directory;
        flags = { enrollmentsFailed: res.enrollmentsFailed, rosterFailed: res.rosterFailed };
      },
      error: () => (failed = true),
    });

    http
      .expectOne('/api/course/course-cohorts/course-1/enrollments?page=0&size=100')
      .flush({}, { status: 500, statusText: 'Server Error' });
    http
      .expectOne('/api/course/course-cohorts/course-1/students?page=0&size=100')
      .flush({}, { status: 500, statusText: 'Server Error' });

    expect(failed).toBe(false);
    expect(result?.size).toBe(0);
    expect(flags).toEqual({ enrollmentsFailed: true, rosterFailed: true });
  });

  function cohortPage(cohorts: { id: string; courseBaseName?: string }[]): Record<string, unknown> {
    return {
      content: cohorts.map(c => ({
        id: c.id,
        course_base_name: c.courseBaseName ?? null,
        status: 'ACTIVE',
        start_date: '2026-03-01',
        end_date: '2026-11-30',
      })),
      page: 0,
      size: 100,
      total_elements: cohorts.length,
      total_pages: 1,
    };
  }

  function enrollment(
    studentId: string,
    extra: Partial<EnrollmentResponse> = {},
  ): EnrollmentResponse {
    return {
      id: `enr-${studentId}`,
      courseCohortId: 'course-1',
      studentId,
      status: 'VALIDATED',
      enrollmentType: 'MANUAL',
      active: true,
      createdAt: '2026-02-10T10:00:00Z',
      ...extra,
    };
  }

  function roster(extra: Partial<RosterStudent> = {}): RosterStudent {
    return {
      institutionalEmail: 'ana.sosa@frc.utn.edu.ar',
      status: 'ENROLLED',
      ...extra,
    };
  }

  function profile(extra: Partial<PublicProfile> = {}): PublicProfile {
    return {
      id: 'stud-1',
      firstNames: 'Carlos',
      lastNames: 'Tevez',
      email: null,
      legajo: null,
      accountStatus: null,
      ...extra,
    };
  }
});
