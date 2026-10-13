import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { CourseAttempt } from './student-attempts.models';
import { StudentAttemptsService } from './student-attempts.service';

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

  it('returns an empty student map without making external network calls', () => {
    service.getCourseStudents('course-1').subscribe(students => {
      expect(students.size).toBe(0);
    });

    http.expectNone('/api/course/course-cohorts/course-1/participants?role=STUDENT&size=100');
  });
});
