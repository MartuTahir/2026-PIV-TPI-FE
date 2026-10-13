import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { ChallengesService } from '../../data-access/challenges.service';
import { CourseAttempt, StudentInfo } from '../../data-access/student-attempts.models';
import { StudentAttemptsService } from '../../data-access/student-attempts.service';
import { ChallengeStudentAttemptsPageComponent } from './challenge-student-attempts-page.component';

describe('ChallengeStudentAttemptsPageComponent', () => {
  let fixture: ComponentFixture<ChallengeStudentAttemptsPageComponent>;
  let component: ChallengeStudentAttemptsPageComponent;

  const mockAttempts = signal<CourseAttempt[] | undefined>(undefined);
  const mockAttemptsError = signal<unknown>(undefined);
  const mockAttemptsLoading = signal(false);

  const mockStudentsMap = new Map<string, StudentInfo>([
    [
      'stud-1',
      {
        studentId: 'stud-1',
        fullName: 'Carlos Tevez',
        studentNumber: '10101',
        email: 'carlos@boca.com',
      },
    ],
  ]);

  const mockStudentAttemptsService = {
    getAttemptsResource: (): {
      value: typeof mockAttempts;
      error: typeof mockAttemptsError;
      isLoading: typeof mockAttemptsLoading;
      reload: () => void;
    } => ({
      value: mockAttempts,
      error: mockAttemptsError,
      isLoading: mockAttemptsLoading,
      reload: (): void => {
        void 0;
      },
    }),
    getCourseStudents: (): Observable<Map<string, StudentInfo>> => of(mockStudentsMap),
  };

  const mockVersions = signal([{ id: 'v1', versionNumber: 1, title: 'Desafío Algoritmos' }]);
  const mockVersionsError = signal<unknown>(undefined);
  const mockVersionsLoading = signal(false);

  const mockChallengesService = {
    getChallengeVersionsResource: (): {
      value: typeof mockVersions;
      error: typeof mockVersionsError;
      isLoading: typeof mockVersionsLoading;
    } => ({
      value: mockVersions,
      error: mockVersionsError,
      isLoading: mockVersionsLoading,
    }),
  };

  const mockCoursesService = {
    getCohortById: (): Observable<{ id: string; courseBaseName: string }> =>
      of({
        id: 'course-1',
        courseBaseName: 'Algoritmos y Estructuras de Datos',
      }),
  };

  beforeEach(async () => {
    mockAttempts.set(undefined);
    mockAttemptsError.set(undefined);
    mockAttemptsLoading.set(false);

    await TestBed.configureTestingModule({
      imports: [ChallengeStudentAttemptsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({
                courseId: 'course-1',
                challengeId: 'challenge-1',
              }),
            },
            paramMap: of(
              convertToParamMap({
                courseId: 'course-1',
                challengeId: 'challenge-1',
              }),
            ),
          },
        },
        { provide: StudentAttemptsService, useValue: mockStudentAttemptsService },
        { provide: ChallengesService, useValue: mockChallengesService },
        { provide: CoursesService, useValue: mockCoursesService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders challenge title and course identifier', () => {
    expect(component.challengeTitle()).toBe('Desafío Algoritmos');
    expect(component.courseId()).toBe('course-1');
    expect(component.challengeId()).toBe('challenge-1');
  });

  it('enriches attempt with student roster data and fallback for unknown student', () => {
    mockAttempts.set([
      {
        attemptId: 'att-1',
        studentId: 'stud-1',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 1,
        status: 'COMPLETED',
        startedAt: '2026-10-10T10:00:00Z',
        submittedAt: '2026-10-10T10:30:00Z',
        completedAt: '2026-10-10T10:35:00Z',
        durationMinutes: 35,
        score: 100,
        effectiveScore: 90,
        verdict: 'PASSED',
        late: false,
        closureReason: null,
      },
      {
        attemptId: 'att-2',
        studentId: 'unknown-uuid-12345678',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 1,
        status: 'STARTED',
        startedAt: '2026-10-10T11:00:00Z',
        submittedAt: null,
        completedAt: null,
        durationMinutes: null,
        score: null,
        effectiveScore: null,
        verdict: null,
        late: false,
        closureReason: null,
      },
    ]);
    fixture.detectChanges();

    const rows = component.enrichedAttempts();
    expect(rows.length).toBe(2);
    expect(rows[0].studentName).toBe('stud-1');
    expect(rows[1].studentName).toBe('unknown-uuid-12345678');
  });

  it('does NOT display 0 or Desaprobado for extraordinary closures (closureReason != null)', () => {
    const timeoutAttempt: CourseAttempt = {
      attemptId: 'att-timeout',
      studentId: 'stud-1',
      courseId: 'course-1',
      challengeId: 'challenge-1',
      attemptNumber: 1,
      status: 'FAILED',
      startedAt: '2026-10-10T10:00:00Z',
      submittedAt: null,
      completedAt: null,
      durationMinutes: 60,
      score: null,
      effectiveScore: null,
      verdict: null,
      late: false,
      closureReason: 'TIMEOUT',
    };

    expect(component.isExtraordinaryClosure(timeoutAttempt)).toBe(true);
    expect(component.displayScore(timeoutAttempt)).toBe('—');
    expect(component.statusLabel(timeoutAttempt)).toContain('TIMEOUT');
  });

  it('displays dash for in-progress attempts', () => {
    const inProgressAttempt: CourseAttempt = {
      attemptId: 'att-prog',
      studentId: 'stud-1',
      courseId: 'course-1',
      challengeId: 'challenge-1',
      attemptNumber: 2,
      status: 'EVALUATING',
      startedAt: '2026-10-10T10:00:00Z',
      submittedAt: '2026-10-10T10:30:00Z',
      completedAt: null,
      durationMinutes: null,
      score: null,
      effectiveScore: null,
      verdict: null,
      late: false,
      closureReason: null,
    };

    expect(component.isInProgress(inProgressAttempt)).toBe(true);
    expect(component.displayScore(inProgressAttempt)).toBe('—');
  });

  it('displays effective score and indicates base score when different', () => {
    const penalizedAttempt: CourseAttempt = {
      attemptId: 'att-pen',
      studentId: 'stud-1',
      courseId: 'course-1',
      challengeId: 'challenge-1',
      attemptNumber: 2,
      status: 'COMPLETED',
      startedAt: '2026-10-10T10:00:00Z',
      submittedAt: '2026-10-10T10:30:00Z',
      completedAt: '2026-10-10T10:35:00Z',
      durationMinutes: 35,
      score: 100,
      effectiveScore: 80,
      verdict: 'PASSED',
      late: true,
      closureReason: null,
    };

    const formatted = component.displayScore(penalizedAttempt);
    expect(formatted).toContain('80');
    expect(formatted).toContain('100');
  });

  it('handles 403, 404 and 503 HTTP errors appropriately', () => {
    mockAttemptsError.set(new HttpErrorResponse({ status: 403 }));
    fixture.detectChanges();
    expect(component.errorMessage()).toContain('No tienes permisos');

    mockAttemptsError.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();
    expect(component.errorMessage()).toContain('no fue encontrado');

    mockAttemptsError.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();
    expect(component.errorMessage()).toContain('no está disponible');
  });
});
