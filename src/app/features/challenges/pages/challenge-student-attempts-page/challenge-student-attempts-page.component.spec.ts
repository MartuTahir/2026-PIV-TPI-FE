import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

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
    getCourseStudents: (): Observable<Map<string, StudentInfo>> => studentsDirectory$,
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
    getCohortById: (): Observable<{
      id: string;
      courseBaseName: string;
      settings?: Record<string, unknown>;
    }> => cohortResponse$,
  };

  let studentsDirectory$: Observable<Map<string, StudentInfo>>;
  let cohortResponse$: Observable<{
    id: string;
    courseBaseName: string;
    settings?: Record<string, unknown>;
  }>;

  beforeEach(async () => {
    mockAttempts.set(undefined);
    mockAttemptsError.set(undefined);
    mockAttemptsLoading.set(false);
    studentsDirectory$ = of(mockStudentsMap);
    cohortResponse$ = of({
      id: 'course-1',
      courseBaseName: 'Algoritmos y Estructuras de Datos',
    });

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

  it('resolves the student name from the directory', () => {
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
    ]);
    fixture.detectChanges();

    const rows = component.enrichedAttempts();
    expect(rows.length).toBe(1);
    expect(rows[0].studentName).toBe('Carlos Tevez');
    expect(rows[0].studentNumber).toBe('10101');
    expect(rows[0].studentEmail).toBe('carlos@boca.com');
    expect(component.namesUnavailable()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Nombres no disponibles',
    );
  });

  it('falls back to the shortened identifier for unknown students', () => {
    mockAttempts.set([
      {
        attemptId: 'att-2',
        studentId: 'dafa123c-89f5-4721-922b-ac286923a11c',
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
    expect(rows.length).toBe(1);
    expect(rows[0].studentName).toBe('Alumno desconocido (dafa123c)');
  });

  it('shows an informational callout without hiding attempts when names are unavailable', () => {
    studentsDirectory$ = of(new Map<string, StudentInfo>());
    mockAttempts.set([
      {
        attemptId: 'att-3',
        studentId: 'dafa123c-89f5-4721-922b-ac286923a11c',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 1,
        status: 'COMPLETED',
        startedAt: '2026-10-10T10:00:00Z',
        submittedAt: '2026-10-10T10:30:00Z',
        completedAt: '2026-10-10T10:35:00Z',
        durationMinutes: 35,
        score: 100,
        effectiveScore: 100,
        verdict: 'PASSED',
        late: false,
        closureReason: null,
      },
    ]);
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    const failed = failureFixture.componentInstance;
    expect(failed.namesUnavailable()).toBe(true);
    expect(failed.enrichedAttempts().length).toBe(1);
    expect(failed.enrichedAttempts()[0].studentName).toBe('Alumno desconocido (dafa123c)');
    const text = (failureFixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Nombres no disponibles');
    // Informative callout: never announced as an assertive error.
    expect(
      (failureFixture.nativeElement as HTMLElement).querySelector('[role="alert"]'),
    ).toBeNull();
  });

  it('flags names as unavailable when the directory request fails', () => {
    studentsDirectory$ = throwError(() => new Error('Courses down'));
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    expect(failureFixture.componentInstance.namesUnavailable()).toBe(true);
    expect(failureFixture.componentInstance.studentsMap().size).toBe(0);
  });

  it('falls back to the shortened course id when the cohort lookup fails', () => {
    cohortResponse$ = throwError(() => new Error('Courses down'));
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    expect(failureFixture.componentInstance.courseName()).toBe('course-1'.slice(0, 8));
  });

  it('uses the cohort display name when the base name is missing', () => {
    cohortResponse$ = of({
      id: 'course-1',
      courseBaseName: '',
      settings: { display_name: 'Progamacion III' },
    });
    const namedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    namedFixture.detectChanges();

    expect(namedFixture.componentInstance.courseName()).toBe('Progamacion III');
  });

  it('uses the base name when no display name is configured', () => {
    cohortResponse$ = of({
      id: 'course-1',
      courseBaseName: 'Algoritmos y Estructuras de Datos',
      settings: {},
    });
    const namedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    namedFixture.detectChanges();

    expect(namedFixture.componentInstance.courseName()).toBe('Algoritmos y Estructuras de Datos');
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
