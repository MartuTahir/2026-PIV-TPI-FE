import { HttpErrorResponse } from '@angular/common/http';
import { Provider, Signal, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { BehaviorSubject, Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { provideEnglishI18n, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  BreadcrumbService,
  ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { ChallengesService } from '../../data-access/challenges.service';
import {
  ChallengeCourseAssignment,
  CourseAttempt,
  StudentInfo,
} from '../../data-access/student-attempts.models';
import {
  CourseAttemptsPage,
  CourseStudentsResult,
  StudentAttemptsService,
} from '../../data-access/student-attempts.service';
import { AssessmentDeepLinkService } from '../../practical-challenges/data-access/assessment-deep-link.service';
import {
  AttemptReviewPackage,
  AttemptReviewSession,
} from '../../practical-challenges/data-access/attempt-review-package.models';
import {
  AttemptReviewPackageService,
  AttemptReviewSessionError,
} from '../../practical-challenges/data-access/attempt-review-package.service';
import { AttemptReviewDesktopActionComponent } from '../../ui/attempt-review-desktop-action/attempt-review-desktop-action.component';
import {
  ChallengeStudentAttemptsPageComponent,
  DESKTOP_LAUNCH_GRACE_MS,
} from './challenge-student-attempts-page.component';

/** Directory result of a fully successful load. */
function loaded(directory: Map<string, StudentInfo>): CourseStudentsResult {
  return { directory, enrollmentsFailed: false, rosterFailed: false };
}

describe('ChallengeStudentAttemptsPageComponent', () => {
  /** Capabilities the PermissionsService stub grants in the current test. */
  const granted = new Set<string>();
  let fixture: ComponentFixture<ChallengeStudentAttemptsPageComponent>;
  let component: ChallengeStudentAttemptsPageComponent;

  let paramMap$: BehaviorSubject<ParamMap>;
  let queryParamMap$: BehaviorSubject<ParamMap>;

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

  let assignedCourses$: Observable<ChallengeCourseAssignment[]>;
  let studentsDirectory$: Observable<CourseStudentsResult>;
  let cohortResponse$: Observable<{
    id: string;
    courseBaseName: string;
    settings?: Record<string, unknown>;
  }>;

  const mockStudentAttemptsService = {
    getAttemptsResource: (): {
      value: Signal<CourseAttemptsPage | undefined>;
      error: typeof mockAttemptsError;
      isLoading: typeof mockAttemptsLoading;
      reload: () => void;
    } => ({
      // An unpaged answer (no total), so the page filters and slices in memory.
      value: computed(() => {
        const items = mockAttempts();
        return items === undefined ? undefined : { items, totalElements: null };
      }),
      error: mockAttemptsError,
      isLoading: mockAttemptsLoading,
      reload: (): void => {
        void 0;
      },
    }),
    getCourseStudents: (): Observable<CourseStudentsResult> => studentsDirectory$,
    getChallengeAssignedCourses: (): Observable<ChallengeCourseAssignment[]> => assignedCourses$,
  };

  const mockVersions = signal<{ id: string; versionNumber: number; title: string }[] | undefined>([
    { id: 'v1', versionNumber: 1, title: 'Desafío Algoritmos' },
  ]);
  const mockVersionsError = signal<unknown>(undefined);
  const mockVersionsLoading = signal(false);

  const reloadVersions = vi.fn();
  const mockChallengesService = {
    getChallengeVersionsResource: (): {
      value: typeof mockVersions;
      error: typeof mockVersionsError;
      isLoading: typeof mockVersionsLoading;
      reload: typeof reloadVersions;
    } => ({
      value: mockVersions,
      error: mockVersionsError,
      isLoading: mockVersionsLoading,
      reload: reloadVersions,
    }),
  };

  const mockCoursesService = {
    getMyCohorts: (): Observable<never[]> => of([]),
    getCohortById: (): Observable<{
      id: string;
      courseBaseName: string;
      settings?: Record<string, unknown>;
    }> => cohortResponse$,
  };

  const mockReviewPackage = signal<AttemptReviewPackage | null | undefined>(undefined);
  const mockReviewError = signal<unknown>(undefined);
  const mockReviewLoading = signal(false);
  const reloadReview = vi.fn();
  const createReviewSession = vi.fn();
  const openDeepLink = vi.fn();

  const mockReviewPackageService = {
    getReviewPackageResource: (
      attemptId: () => string | null,
    ): {
      value: Signal<AttemptReviewPackage | null | undefined>;
      error: Signal<unknown>;
      isLoading: Signal<boolean>;
      status: Signal<'idle' | 'loading' | 'error' | 'resolved'>;
      reload: typeof reloadReview;
    } => ({
      value: computed(() => (attemptId() ? mockReviewPackage() : undefined)),
      error: computed(() => (attemptId() ? mockReviewError() : undefined)),
      isLoading: computed(() => (attemptId() ? mockReviewLoading() : false)),
      status: computed(() => {
        if (!attemptId()) return 'idle';
        if (mockReviewError()) return 'error';
        if (mockReviewLoading()) return 'loading';
        return 'resolved';
      }),
      reload: reloadReview,
    }),
    createReviewSession,
  };

  beforeEach(async () => {
    granted.clear();
    granted.add('authorChallenges');
    granted.add('listOwnCohorts');
    mockReviewPackage.set(undefined);
    mockReviewError.set(undefined);
    mockReviewLoading.set(false);
    reloadReview.mockClear();
    createReviewSession.mockReset();
    openDeepLink.mockReset();
    mockAttempts.set(undefined);
    mockAttemptsError.set(undefined);
    mockAttemptsLoading.set(false);
    mockVersions.set([{ id: 'v1', versionNumber: 1, title: 'Desafío Algoritmos' }]);
    mockVersionsLoading.set(false);
    mockVersionsError.set(undefined);
    reloadVersions.mockClear();
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: 'Algoritmos y Estructuras de Datos' },
    ]);
    paramMap$ = new BehaviorSubject<ParamMap>(
      convertToParamMap({
        courseId: 'course-1',
        challengeId: 'challenge-1',
      }),
    );
    queryParamMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));
    studentsDirectory$ = of(loaded(mockStudentsMap));
    cohortResponse$ = of({
      id: 'course-1',
      courseBaseName: 'Algoritmos y Estructuras de Datos',
    });

    await configureTestBed(provideSpanishI18n());

    fixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function configureTestBed(i18nProvider: Provider): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ChallengeStudentAttemptsPageComponent],
      providers: [
        i18nProvider,
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get paramMap(): ParamMap {
                return paramMap$.value;
              },
              get queryParamMap(): ParamMap {
                return queryParamMap$.value;
              },
            },
            paramMap: paramMap$.asObservable(),
            queryParamMap: queryParamMap$.asObservable(),
          },
        },
        { provide: StudentAttemptsService, useValue: mockStudentAttemptsService },
        { provide: ChallengesService, useValue: mockChallengesService },
        { provide: CoursesService, useValue: mockCoursesService },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => granted.has(capability) },
        },
        { provide: AttemptReviewPackageService, useValue: mockReviewPackageService },
        { provide: AssessmentDeepLinkService, useValue: { open: openDeepLink } },
      ],
    }).compileComponents();
  }

  it('renders challenge title and course identifier', () => {
    expect(component.challengeTitle()).toBe('Desafío Algoritmos');
    expect(component.courseId()).toBe('course-1');
    expect(component.challengeId()).toBe('challenge-1');
  });

  it('falls back to page title "Intentos por alumno" when challenge versions have no title and never displays a raw UUID', () => {
    mockVersions.set([]);
    fixture.detectChanges();
    expect(component.challengeTitle()).toBe('Intentos por alumno');
    expect(component.challengeTitle()).not.toContain('challenge-1');
  });

  it('falls back to the page title when the challenge title is blank, not only when it is absent', () => {
    mockVersions.set([{ id: 'v1', versionNumber: 1, title: '   ' }]);
    fixture.detectChanges();
    expect(component.challengeTitle()).toBe('Intentos por alumno');
    expect(component.challengeTitle().trim()).not.toBe('');
  });

  it('trims the spaces around a real challenge title', () => {
    mockVersions.set([{ id: 'v1', versionNumber: 1, title: '  Desafío Algoritmos  ' }]);
    fixture.detectChanges();
    expect(component.challengeTitle()).toBe('Desafío Algoritmos');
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
    expect(component.studentSub(rows[0])).toBe('Legajo: 10101 · carlos@boca.com');
    expect(component.namesUnavailable()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Nombres no disponibles',
    );
  });

  it('falls back to "Alumno desconocido" without UUID for unknown students', () => {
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
    expect(rows[0].studentName).toBe('Alumno desconocido');
  });

  it('shows an informational callout without hiding attempts when names are unavailable', () => {
    studentsDirectory$ = of(loaded(new Map<string, StudentInfo>()));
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
    expect(failed.enrichedAttempts()[0].studentName).toBe('Alumno desconocido');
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

    expect(failureFixture.componentInstance.enrollmentsFailed()).toBe(true);
    expect(failureFixture.componentInstance.rosterFailed()).toBe(true);
    expect(failureFixture.componentInstance.studentsMap().size).toBe(0);
  });

  it('warns about a failed enrollments query instead of showing an empty list silently', () => {
    studentsDirectory$ = of({
      directory: new Map<string, StudentInfo>(),
      enrollmentsFailed: true,
      rosterFailed: false,
    });
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    expect(failureFixture.componentInstance.enrollmentsFailed()).toBe(true);
    expect(failureFixture.componentInstance.namesUnavailable()).toBe(false);
    const text = (failureFixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No pudimos consultar los alumnos inscriptos');
  });

  it('warns about a failed roster query instead of swallowing it', () => {
    studentsDirectory$ = of({
      directory: new Map<string, StudentInfo>(),
      enrollmentsFailed: false,
      rosterFailed: true,
    });
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    expect(failureFixture.componentInstance.rosterFailed()).toBe(true);
    const text = (failureFixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No pudimos obtener el padrón de alumnos');
  });

  it('falls back to unnamed course when the cohort lookup fails and no assigned name exists', () => {
    cohortResponse$ = throwError(() => new Error('Courses down'));
    assignedCourses$ = of([{ courseId: 'course-1' }]);
    const failureFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failureFixture.detectChanges();

    expect(failureFixture.componentInstance.courseName()).toBe('Curso sin nombre');
  });

  it('does not fetch the cohort again when the language changes', async () => {
    // Without an assigned name the effect translates the unnamed-course fallback.
    assignedCourses$ = of([{ courseId: 'course-1' }]);
    const getCohortSpy = vi.spyOn(mockCoursesService, 'getCohortById');
    const unnamedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    unnamedFixture.detectChanges();
    expect(getCohortSpy).toHaveBeenCalledTimes(1);

    await unnamedFixture.componentInstance.i18n.setLang('en');
    unnamedFixture.detectChanges();

    expect(getCohortSpy).toHaveBeenCalledTimes(1);
    getCohortSpy.mockRestore();
    unnamedFixture.destroy();
  });

  it('uses the cohort display name when the base name is missing', () => {
    // The case converter delivers camelCase to the component (courses refactor c1b36c53e).
    cohortResponse$ = of({
      id: 'course-1',
      courseBaseName: '',
      settings: { displayName: 'Progamacion III' },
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
    expect(component.statusLabel(timeoutAttempt)).toBe('Cerrado');
    expect(component.closureReasonTooltip(timeoutAttempt)).toBe('Tiempo agotado');
    expect(component.statusTone(timeoutAttempt)).toBe('neutral');
    expect(component.statusAppearance(timeoutAttempt)).toBe('outline');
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
    expect(component.errorMessage()).toContain('No tenés permisos');
    expect(component.errorMessage()).toContain('Pedí acceso al titular del curso');

    mockAttemptsError.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();
    expect(component.errorMessage()).toContain('No encontramos');

    mockAttemptsError.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();
    expect(component.errorMessage()).toContain('Volvé a intentarlo en unos minutos');
  });

  it('shows the English texts for 403 and 503 when the language is English', async () => {
    TestBed.resetTestingModule();
    await configureTestBed(provideEnglishI18n());
    const englishFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    englishFixture.detectChanges();

    mockAttemptsError.set(new HttpErrorResponse({ status: 403 }));
    englishFixture.detectChanges();
    expect(englishFixture.componentInstance.errorMessage()).toBe(
      'You do not have permission to view the attempts of this course. Ask the course owner or an administrator for access.',
    );

    mockAttemptsError.set(new HttpErrorResponse({ status: 503 }));
    englishFixture.detectChanges();
    expect(englishFixture.componentInstance.errorMessage()).toBe('Try again in a few minutes.');
    englishFixture.destroy();
  });

  it('recognizes wrapped API failures without exposing technical details', () => {
    mockAttemptsError.set(
      new ApiError(
        { status: 403, detail: 'private backend detail' } as ProblemDetails,
        'access-denied',
      ),
    );
    fixture.detectChanges();
    expect(component.errorMessage()).toBe(
      'No tenés permisos para consultar los intentos de este curso. Pedí acceso al titular del curso o a un administrador.',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'private backend detail',
    );
  });

  it('retries the failed attempts from the visible button and preserves filters', () => {
    const reload = vi.spyOn(component.attemptsResource, 'reload');
    component.searchQuery.set('Carlos');
    component.statusFilter.set('PASSED');
    mockAttemptsError.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.error-container button',
    );
    expect(button?.textContent).toContain('Reintentar');
    button!.click();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(component.searchQuery()).toBe('Carlos');
    expect(component.statusFilter()).toBe('PASSED');
  });

  it('retries the challenge details when that source failed', () => {
    mockVersionsError.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    component.retryLoad();
    expect(reloadVersions).toHaveBeenCalledTimes(1);
  });

  it('retries a failed course assignment lookup instead of leaving an empty course list', () => {
    assignedCourses$ = throwError(() => new HttpErrorResponse({ status: 503 }));
    const failedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failedFixture.detectChanges();
    expect(failedFixture.componentInstance.errorMessage()).toContain(
      'Volvé a intentarlo en unos minutos',
    );
    assignedCourses$ = of([{ courseId: 'course-1', courseName: 'Algorithms' }]);
    failedFixture.componentInstance.retryLoad();
    failedFixture.detectChanges();
    expect(failedFixture.componentInstance.assignmentError()).toBeNull();
    expect(failedFixture.componentInstance.selectedCourseId()).toBe('course-1');
    failedFixture.destroy();
  });

  it('does NOT display the challenge ID in the header meta', () => {
    const metaText =
      (fixture.nativeElement as HTMLElement).querySelector('.header-meta')?.textContent ?? '';
    expect(metaText).not.toContain('challenge-1');
  });

  it('renders a skeleton for the course name while course lookup is in progress', () => {
    component.isLoadingCourse.set(true);
    fixture.detectChanges();

    const courseSkeleton = (fixture.nativeElement as HTMLElement).querySelector(
      '.header-meta generic-skeleton',
    );
    expect(courseSkeleton).not.toBeNull();
  });

  it('renders table loading skeletons while attempts or student directory are loading', () => {
    component.isLoadingStudents.set(true);
    fixture.detectChanges();

    expect(component.isLoadingTable()).toBe(true);
    const skeletons = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.loading-container generic-skeleton',
    );
    expect(skeletons.length).toBe(5);
  });

  it('does NOT display the prefix in the challenge title header', () => {
    const titleEl = (fixture.nativeElement as HTMLElement).querySelector('#attempts-page-title');
    expect(titleEl?.textContent?.trim()).toBe('Desafío Algoritmos');
    expect(titleEl?.textContent).not.toContain('Intentos por alumno:');
  });

  it('renders a skeleton for the challenge title while versions are loading', () => {
    mockVersionsLoading.set(true);
    mockVersions.set(undefined);
    fixture.detectChanges();

    expect(component.isLoadingTitle()).toBe(true);
    const titleSkeleton = (fixture.nativeElement as HTMLElement).querySelector('.title-skeleton');
    expect(titleSkeleton).not.toBeNull();
  });

  it('provides clear, unified status options in the filter combobox', () => {
    const values = component.statusOptions().map(opt => opt.value);
    expect(values).toEqual([
      'ALL',
      'PASSED',
      'NOT_PASSED',
      'AWAITING_CORRECTION',
      'STARTED',
      'CLOSED',
    ]);
  });

  it('filters attempts by resolved status in the enrichedAttempts signal', () => {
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
        studentId: 'stud-1',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 2,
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
      {
        attemptId: 'att-3',
        studentId: 'stud-1',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 3,
        status: 'FAILED',
        startedAt: '2026-10-10T12:00:00Z',
        submittedAt: null,
        completedAt: null,
        durationMinutes: null,
        score: null,
        effectiveScore: null,
        verdict: null,
        late: false,
        closureReason: 'CANCELLED',
      },
    ]);
    fixture.detectChanges();

    component.onStatusChange('PASSED');
    expect(component.enrichedAttempts().length).toBe(1);
    expect(component.enrichedAttempts()[0].attemptId).toBe('att-1');

    component.onStatusChange('STARTED');
    expect(component.enrichedAttempts().length).toBe(1);
    expect(component.enrichedAttempts()[0].attemptId).toBe('att-2');

    component.onStatusChange('CLOSED');
    expect(component.enrichedAttempts().length).toBe(1);
    expect(component.enrichedAttempts()[0].attemptId).toBe('att-3');

    component.onStatusChange('ALL');
    expect(component.enrichedAttempts().length).toBe(3);
  });

  it('does NOT contain a separate verdict column', () => {
    const keys = component.columns().map(c => c.key);
    expect(keys).toContain('status');
    expect(keys).not.toContain('verdict');
  });

  it('renders Apertura (startedAt) and Entrega (submittedAt) in the dates column without evaluation date', () => {
    mockAttempts.set([
      {
        attemptId: 'att-dates',
        studentId: 'stud-1',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 1,
        status: 'COMPLETED',
        startedAt: '2026-10-10T10:00:00Z',
        submittedAt: '2026-10-10T10:30:00Z',
        completedAt: '2026-10-10T10:45:00Z',
        durationMinutes: 30,
        score: 100,
        effectiveScore: 100,
        verdict: 'PASSED',
        late: false,
        closureReason: null,
      },
    ]);
    fixture.detectChanges();

    const datesCell = (fixture.nativeElement as HTMLElement).querySelector('.dates-cell');
    expect(datesCell).not.toBeNull();
    const text = datesCell?.textContent ?? '';
    expect(text).toContain('Apertura:');
    expect(text).toContain('Entrega:');
  });

  it('keeps title and course skeletons visible until attempts and students have also loaded (unified reveal)', () => {
    // Versions have loaded
    mockVersionsLoading.set(false);
    mockVersions.set([{ id: 'v1', versionNumber: 1, title: 'Desafío Algoritmos' }]);
    // Course has loaded
    component.isLoadingCourse.set(false);
    component.courseName.set('Algoritmos 1');

    // But attempts are still in progress
    mockAttemptsLoading.set(true);
    mockAttempts.set(undefined);
    fixture.detectChanges();

    expect(component.isInitialLoading()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.title-skeleton')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.course-skeleton')).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.loading-container'),
    ).not.toBeNull();

    // Now attempts finish loading
    mockAttemptsLoading.set(false);
    mockAttempts.set([]);
    component.isLoadingStudents.set(false);
    fixture.detectChanges();

    expect(component.isInitialLoading()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.title-skeleton')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.course-skeleton')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('#attempts-page-title')
        ?.textContent?.trim(),
    ).toBe('Desafío Algoritmos');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.header-meta')?.textContent,
    ).toContain('Algoritmos 1');
  });

  it('handles 404 error when challenge is not found and dismisses skeletons', () => {
    mockVersionsError.set(new HttpErrorResponse({ status: 404 }));
    mockVersionsLoading.set(false);
    mockVersions.set(undefined);
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('No encontramos');
    expect(component.isInitialLoading()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.error-container')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.title-skeleton')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.course-skeleton')).toBeNull();
  });

  it('handles 404 error when course is not found', () => {
    cohortResponse$ = throwError(() => new HttpErrorResponse({ status: 404 }));
    const notFoundFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    notFoundFixture.detectChanges();

    expect(notFoundFixture.componentInstance.errorMessage()).toContain('No encontramos');
    expect(notFoundFixture.componentInstance.isInitialLoading()).toBe(false);
    expect(
      (notFoundFixture.nativeElement as HTMLElement).querySelector('.error-container'),
    ).not.toBeNull();
  });

  it('displays select in header and prompt empty state when multiple courses are assigned and none selected', () => {
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: 'Algoritmos A' },
      { courseId: 'course-2', courseName: 'Algoritmos B' },
    ]);
    paramMap$.next(convertToParamMap({ challengeId: 'challenge-1' }));
    queryParamMap$.next(convertToParamMap({}));
    const multiFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    multiFixture.detectChanges();

    expect(multiFixture.componentInstance.assignedCourses().length).toBe(2);
    expect(multiFixture.componentInstance.selectedCourseId()).toBe('');
    expect(multiFixture.componentInstance.courseOptions().length).toBe(2);

    const selectEl = (multiFixture.nativeElement as HTMLElement).querySelector(
      '#course-filter-select',
    );
    expect(selectEl).not.toBeNull();

    const emptyPrompt = (multiFixture.nativeElement as HTMLElement).querySelector(
      '.empty-container generic-empty-state',
    );
    expect(emptyPrompt).not.toBeNull();
    expect(
      (multiFixture.nativeElement as HTMLElement).querySelector('.loading-container'),
    ).toBeNull();
  });

  it('labels the course combobox with the enriched course names and unnamed course fallback', () => {
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: 'Algoritmos A' },
      { courseId: 'dafa123c-89f5-4721-922b-ac286923a11c' },
    ]);
    const labeledFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    labeledFixture.detectChanges();

    expect(labeledFixture.componentInstance.courseOptions()).toEqual([
      { value: 'course-1', label: 'Algoritmos A' },
      { value: 'dafa123c-89f5-4721-922b-ac286923a11c', label: 'Curso sin nombre' },
    ]);
  });

  it('labels a blank course name as unnamed too, so no option is ever empty', () => {
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: '   ' },
      { courseId: 'course-2', courseName: '' },
    ]);
    const blankFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    blankFixture.detectChanges();

    expect(blankFixture.componentInstance.courseOptions()).toEqual([
      { value: 'course-1', label: 'Curso sin nombre' },
      { value: 'course-2', label: 'Curso sin nombre' },
    ]);
  });

  it('trims the spaces around a real course name', () => {
    assignedCourses$ = of([{ courseId: 'course-1', courseName: '  Algoritmos A  ' }]);
    const trimmedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    trimmedFixture.detectChanges();

    expect(trimmedFixture.componentInstance.courseOptions()).toEqual([
      { value: 'course-1', label: 'Algoritmos A' },
    ]);
  });

  it('does NOT render table skeletons on entry when multiple courses exist and none is selected', () => {
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: 'Curso A' },
      { courseId: 'course-2', courseName: 'Curso B' },
    ]);
    paramMap$.next(convertToParamMap({ challengeId: 'challenge-1' }));
    queryParamMap$.next(convertToParamMap({}));
    const testFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    testFixture.detectChanges();

    expect(testFixture.componentInstance.isInitialLoading()).toBe(false);
    expect(
      (testFixture.nativeElement as HTMLElement).querySelector('.loading-container'),
    ).toBeNull();
    expect(
      (testFixture.nativeElement as HTMLElement).querySelector('.empty-container'),
    ).not.toBeNull();
  });

  it('renders table skeletons on entry when exactly one course is available and attempts are loading', () => {
    assignedCourses$ = of([{ courseId: 'course-1', courseName: 'Curso Unico' }]);
    paramMap$.next(convertToParamMap({ challengeId: 'challenge-1' }));
    mockAttemptsLoading.set(true);
    mockAttempts.set(undefined);
    const testFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    testFixture.detectChanges();

    expect(testFixture.componentInstance.assignedCourses().length).toBe(1);
    expect(testFixture.componentInstance.selectedCourseId()).toBe('course-1');
    expect(testFixture.componentInstance.isInitialLoading()).toBe(true);
    expect(
      (testFixture.nativeElement as HTMLElement).querySelector('.loading-container'),
    ).not.toBeNull();
  });

  it('updates selectedCourseId and navigates when onCourseChange is called', () => {
    const router = TestBed.inject(Router);
    const route = TestBed.inject(ActivatedRoute);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.onCourseChange('course-2');

    expect(component.selectedCourseId()).toBe('course-2');
    expect(navigateSpy).toHaveBeenCalledWith([], {
      relativeTo: route,
      queryParams: { courseId: 'course-2' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('keeps the course of the URL when the assignment list does not contain it', () => {
    assignedCourses$ = of([]);
    const linkedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    linkedFixture.detectChanges();

    expect(linkedFixture.componentInstance.selectedCourseId()).toBe('course-1');
    expect(linkedFixture.componentInstance.assignedCourses()).toEqual([
      { courseId: 'course-1', courseName: 'course-1' },
    ]);
    expect(
      (linkedFixture.nativeElement as HTMLElement).querySelector('.no-courses-label'),
    ).toBeNull();
  });

  it('links to the submissions tracking of the selected course to annul attempts', () => {
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a.tracking-link',
    );
    expect(link?.getAttribute('href')).toBe('/challenges/challenge-1/tracking?cohortId=course-1');
    expect(link?.textContent).toContain('Gestionar intentos');
  });

  it('hides the tracking link without the author capability (ADMIN)', () => {
    granted.delete('authorChallenges');
    const adminFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    adminFixture.detectChanges();

    expect(adminFixture.componentInstance.selectedCourseId()).toBe('course-1');
    expect((adminFixture.nativeElement as HTMLElement).querySelector('a.tracking-link')).toBeNull();
  });

  it('keeps a course that only arrives as the ?courseId= query param', () => {
    paramMap$.next(convertToParamMap({ challengeId: 'challenge-1' }));
    queryParamMap$.next(convertToParamMap({ courseId: 'course-9' }));
    assignedCourses$ = of([{ courseId: 'course-1', courseName: 'Algoritmos A' }]);
    const queryFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    queryFixture.detectChanges();

    expect(queryFixture.componentInstance.selectedCourseId()).toBe('course-9');
    expect(queryFixture.componentInstance.assignedCourses().map(c => c.courseId)).toEqual([
      'course-1',
      'course-9',
    ]);
  });

  it('does not duplicate a URL course that is already in the assignment list', () => {
    assignedCourses$ = of([
      { courseId: 'course-1', courseName: 'Algoritmos A' },
      { courseId: 'course-2', courseName: 'Algoritmos B' },
    ]);
    const listedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    listedFixture.detectChanges();

    expect(listedFixture.componentInstance.assignedCourses().length).toBe(2);
    expect(listedFixture.componentInstance.selectedCourseId()).toBe('course-1');
  });

  it('labels an added URL course with its short id instead of "Curso sin nombre"', () => {
    paramMap$.next(
      convertToParamMap({
        courseId: 'dafa123c-89f5-4721-922b-ac286923a11c',
        challengeId: 'challenge-1',
      }),
    );
    assignedCourses$ = of([{ courseId: 'course-1', courseName: 'Algoritmos A' }]);
    const labelFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    labelFixture.detectChanges();

    const labels = labelFixture.componentInstance.courseOptions().map(o => o.label);
    expect(labels).toEqual(['Algoritmos A', 'dafa123c']);
  });

  it('keeps the URL course selected when the assignment lookup fails', () => {
    assignedCourses$ = throwError(() => new HttpErrorResponse({ status: 503 }));
    const failedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failedFixture.detectChanges();

    expect(failedFixture.componentInstance.selectedCourseId()).toBe('course-1');
    expect(failedFixture.componentInstance.assignmentError()).not.toBeNull();
    failedFixture.destroy();
  });

  it('shows no courses assigned state when challenge has 0 assigned courses', () => {
    const cohortLookup = vi.spyOn(mockCoursesService, 'getMyCohorts');
    assignedCourses$ = of([]);
    paramMap$.next(convertToParamMap({ challengeId: 'challenge-1' }));
    const zeroFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    zeroFixture.detectChanges();

    expect(zeroFixture.componentInstance.assignedCourses().length).toBe(0);
    expect(zeroFixture.componentInstance.selectedCourseId()).toBe('');

    const noCoursesEl = (zeroFixture.nativeElement as HTMLElement).querySelector(
      '.no-courses-label',
    );
    expect(noCoursesEl?.textContent?.trim()).toContain('Sin cursos asignados');

    const emptyContainer = (zeroFixture.nativeElement as HTMLElement).querySelector(
      '.empty-container generic-empty-state',
    );
    expect(emptyContainer).not.toBeNull();
    expect(cohortLookup).not.toHaveBeenCalled();
    cohortLookup.mockRestore();
  });

  it('shows an error rather than unrelated cohorts when assignments cannot load', () => {
    const cohortLookup = vi.spyOn(mockCoursesService, 'getMyCohorts');
    assignedCourses$ = throwError(() => new Error('Roadmap unavailable'));
    const failedFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    failedFixture.detectChanges();

    // Only the course in the URL is kept; no unrelated cohorts are offered.
    expect(failedFixture.componentInstance.assignedCourses()).toEqual([
      { courseId: 'course-1', courseName: 'course-1' },
    ]);
    expect(failedFixture.componentInstance.selectedCourseId()).toBe('course-1');
    expect(
      (failedFixture.nativeElement as HTMLElement).querySelector('.error-container'),
    ).not.toBeNull();
    expect(cohortLookup).not.toHaveBeenCalled();
    cohortLookup.mockRestore();
  });

  it('ignores the previous student directory after switching courses', () => {
    const oldDirectory = new Subject<CourseStudentsResult>();
    studentsDirectory$ = oldDirectory;
    const switchingFixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
    switchingFixture.detectChanges();

    const currentDirectory = new Map<string, StudentInfo>([
      ['student-2', { studentId: 'student-2', fullName: 'Ana', studentNumber: null, email: null }],
    ]);
    studentsDirectory$ = of(loaded(currentDirectory));
    switchingFixture.componentInstance.onCourseChange('course-2');
    switchingFixture.detectChanges();

    oldDirectory.next(loaded(mockStudentsMap));
    expect(switchingFixture.componentInstance.studentsMap()).toBe(currentDirectory);
  });

  it('slices attempts into pages of at most 10 items and renders pagination when total > 10', () => {
    const attempts: CourseAttempt[] = Array.from({ length: 13 }, (_, i) => ({
      attemptId: `att-${i + 1}`,
      studentId: `stud-${i + 1}`,
      courseId: 'course-1',
      challengeId: 'challenge-1',
      attemptNumber: 1,
      status: 'COMPLETED',
      startedAt: '2026-10-10T10:00:00Z',
      submittedAt: '2026-10-10T10:30:00Z',
      completedAt: '2026-10-10T10:35:00Z',
      durationMinutes: 30,
      score: 100,
      effectiveScore: 100,
      verdict: 'PASSED',
      late: false,
      closureReason: null,
    }));
    mockAttempts.set(attempts);
    fixture.detectChanges();

    expect(component.pageSize()).toBe(10);
    expect(component.totalAttempts()).toBe(13);
    expect(component.paginatedAttempts().length).toBe(10);
    expect(component.tableRows().length).toBe(10);

    const pagerEl = (fixture.nativeElement as HTMLElement).querySelector('.pagination');
    expect(pagerEl).not.toBeNull();

    // Switch to page 1 (second page)
    component.onPageChange(1);
    fixture.detectChanges();

    expect(component.page()).toBe(1);
    expect(component.paginatedAttempts().length).toBe(3);
    expect(component.tableRows().length).toBe(3);
  });

  it('resets page to 0 when search query or status filter changes', () => {
    component.page.set(2);

    component.onSearchChange('carlos');
    expect(component.page()).toBe(0);

    component.page.set(2);
    component.onStatusChange('PASSED');
    expect(component.page()).toBe(0);

    component.page.set(2);
    component.onCourseChange('course-2');
    expect(component.page()).toBe(0);
  });

  describe('contextual help', () => {
    it('places the help hint beside the heading and not inside it', () => {
      const root = fixture.nativeElement as HTMLElement;
      const trigger = root.querySelector<HTMLButtonElement>('.title-row app-help-hint button');
      expect(trigger).not.toBeNull();
      expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Intentos de alumnos');
      expect(root.querySelector('generic-title app-help-hint')).toBeNull();
    });

    it('renders the challenge version badge in the title row', () => {
      expect(component.challengeVersion()).toBe(1);
      const root = fixture.nativeElement as HTMLElement;
      const badge = root.querySelector('.title-row generic-badge.version-badge');
      expect(badge).not.toBeNull();
      expect(badge?.textContent?.trim()).toBe('v1');
      expect(badge?.getAttribute('aria-label')).toBe('Versión 1');
    });
  });

  describe('breadcrumb hierarchy', () => {
    it('binds breadcrumbs connecting to course when courseId is selected', () => {
      let bound: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        bound = factory;
      });

      fixture = TestBed.createComponent(ChallengeStudentAttemptsPageComponent);
      component = fixture.componentInstance;
      expect(bound).toBeDefined();
      component.selectedCourseId.set('course-1');
      component.courseName.set('Programación IV');
      const crumbs = bound?.();
      expect(crumbs).toEqual([
        { label: 'Mis cursos', path: '/courses' },
        { label: 'Programación IV', path: '/courses/course-1/general' },
      ]);
      expect(JSON.stringify(crumbs)).not.toContain('/challenges');
    });
  });

  describe('A+F review package', () => {
    const REVIEW_PACKAGE: AttemptReviewPackage = {
      attemptId: 'att-review',
      studentId: 'stud-1',
      studentName: 'Carlos Tevez',
      studentNumber: '10101',
      attemptNumber: 1,
      challengeId: 'challenge-1',
      challengeTitle: 'Desafío Algoritmos',
      submittedSha: '0123456789abcdef0123456789abcdef01234567',
      submittedAt: '2026-10-10T10:30:00Z',
      reviewMode: 'PREVIEW_FRONT',
      archiveAvailable: true,
      correctionAvailable: false,
      files: null,
      filesTruncated: false,
      diff: null,
      tests: null,
      correction: null,
      sql: null,
    };

    const SESSION: AttemptReviewSession = {
      code: '7KQX-M2XP',
      expiresAt: '2099-01-01T00:00:00Z',
      launchUri: 'tpi-assessment://review?code=7KQX-M2XP',
      downloadUrl: 'https://preview.invalid/desktop-app',
      windowsLaunchCommand: "irm 'https://preview.invalid/review.ps1?code=7KQX-M2XP' | iex",
      unixLaunchCommand: "curl -fsSL 'https://preview.invalid/review.sh?code=7KQX-M2XP' | sh",
    };

    function attemptWithStatus(status: CourseAttempt['status']): CourseAttempt {
      return {
        attemptId: 'att-review',
        studentId: 'stud-1',
        courseId: 'course-1',
        challengeId: 'challenge-1',
        attemptNumber: 1,
        status,
        startedAt: '2026-10-10T10:00:00Z',
        submittedAt: '2026-10-10T10:30:00Z',
        completedAt: null,
        durationMinutes: 30,
        score: null,
        effectiveScore: null,
        verdict: null,
        late: false,
        closureReason: null,
      };
    }

    function reviewButton(): HTMLButtonElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.review-cell generic-button button',
      );
    }

    function drawerHost(): HTMLElement | null {
      return (fixture.nativeElement as HTMLElement).querySelector(
        'app-attempt-review-drawer generic-drawer',
      );
    }

    function prepareButton(): HTMLButtonElement | null {
      return (
        drawerHost()?.querySelector<HTMLButtonElement>(
          'app-attempt-review-desktop-action generic-button button',
        ) ?? null
      );
    }

    function actionComponent(): AttemptReviewDesktopActionComponent {
      return fixture.debugElement.query(By.directive(AttemptReviewDesktopActionComponent))
        .componentInstance as AttemptReviewDesktopActionComponent;
    }

    it('always offers the review column and the action, with no flag to turn it on', () => {
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();

      expect(component.columns().map(column => column.key)).toContain('review');
      const button = reviewButton();
      expect(button?.textContent).toContain('Revisar entrega');
      expect(button?.getAttribute('aria-label')).toContain('Carlos Tevez');
      expect(button?.getAttribute('aria-label')).toContain('1');
    });

    for (const status of ['STARTED', 'PROVISIONING'] as const) {
      it(`shows a short hint instead of the action while the attempt is ${status}`, () => {
        mockAttempts.set([attemptWithStatus(status)]);
        fixture.detectChanges();

        const cell = (fixture.nativeElement as HTMLElement).querySelector('.review-cell');
        expect(cell?.textContent).toContain('Se habilita cuando el alumno entrega');
        expect(reviewButton()).toBeNull();
      });
    }

    it('explains that a failed attempt has no submission to review', () => {
      mockAttempts.set([attemptWithStatus('FAILED')]);
      fixture.detectChanges();

      const cell = (fixture.nativeElement as HTMLElement).querySelector('.review-cell');
      expect(cell?.textContent).toContain('El intento se cerró sin una entrega para revisar');
      expect(reviewButton()).toBeNull();
    });

    it('opens the drawer with a skeleton, then shows the metadata and the desktop action', () => {
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();

      mockReviewLoading.set(true);
      reviewButton()?.click();
      fixture.detectChanges();

      expect(drawerHost()?.querySelector('.review-loading')?.getAttribute('aria-busy')).toBe(
        'true',
      );

      mockReviewLoading.set(false);
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();

      const text = drawerHost()?.textContent ?? '';
      expect(text).not.toContain('Modo de revisión');
      expect(text).not.toContain('Archivo de la entrega');
      expect(text).toContain('No disponible');
      expect(text).toContain('0123456');
      expect(text).not.toContain('0123456789abcdef0123456789abcdef01234567');
      expect(prepareButton()?.textContent).toContain('Ver ejecución');
    });

    it('tells a failed package in the drawer and retries it there', () => {
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewError.set(new HttpErrorResponse({ status: 503 }));
      fixture.detectChanges();

      const drawer = drawerHost();
      expect(drawer?.textContent).toContain('No pudimos cargar la entrega');

      drawer?.querySelector<HTMLButtonElement>('generic-callout button')?.click();
      expect(reloadReview).toHaveBeenCalledTimes(1);
    });

    it('shows the empty state when the package has no submission to describe', () => {
      mockAttempts.set([attemptWithStatus('COMPLETED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      fixture.detectChanges();

      expect(drawerHost()?.querySelector('generic-empty-state')).not.toBeNull();
      expect(prepareButton()).toBeNull();
    });

    it('prepares the desktop run, hands the deep link to the system and keeps the manual path', () => {
      createReviewSession.mockReturnValue(of(SESSION));
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();

      prepareButton()?.click();
      fixture.detectChanges();

      expect(createReviewSession).toHaveBeenCalledWith('att-review');
      expect(openDeepLink).toHaveBeenCalledWith('tpi-assessment://review?code=7KQX-M2XP');

      const text = drawerHost()?.textContent ?? '';
      expect(text).toContain('7KQX-M2XP');
      expect(text).toContain('Abrir Desktop');
      expect(text).toContain('Descargar la entrega');

      const open = drawerHost()?.querySelector<HTMLAnchorElement>(
        'app-attempt-review-desktop-action a[href="tpi-assessment://review?code=7KQX-M2XP"]',
      );
      expect(open?.textContent).toContain('Abrir Desktop');
      const download = drawerHost()?.querySelector<HTMLAnchorElement>(
        'app-attempt-review-desktop-action a[href="https://preview.invalid/desktop-app"]',
      );
      expect(download?.textContent).toContain('Descargar la entrega');
    });

    it('shows the launch command when the deep link did not take the focus', () => {
      vi.useFakeTimers();
      const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
      try {
        createReviewSession.mockReturnValue(of(SESSION));
        mockAttempts.set([attemptWithStatus('SUBMITTED')]);
        fixture.detectChanges();
        reviewButton()?.click();
        mockReviewPackage.set(REVIEW_PACKAGE);
        fixture.detectChanges();

        prepareButton()?.click();
        fixture.detectChanges();

        expect(drawerHost()?.textContent).not.toContain('¿No se abrió la app?');
        vi.advanceTimersByTime(DESKTOP_LAUNCH_GRACE_MS);
        fixture.detectChanges();

        expect(drawerHost()?.textContent).toContain('¿No se abrió la app?');
      } finally {
        visibility.mockRestore();
        focus.mockRestore();
        vi.useRealTimers();
      }
    });

    it('keeps the launch help hidden when the app took the focus', () => {
      vi.useFakeTimers();
      const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
      try {
        createReviewSession.mockReturnValue(of(SESSION));
        mockAttempts.set([attemptWithStatus('SUBMITTED')]);
        fixture.detectChanges();
        reviewButton()?.click();
        mockReviewPackage.set(REVIEW_PACKAGE);
        fixture.detectChanges();

        prepareButton()?.click();
        fixture.detectChanges();
        vi.advanceTimersByTime(DESKTOP_LAUNCH_GRACE_MS);
        fixture.detectChanges();

        expect(drawerHost()?.textContent).not.toContain('¿No se abrió la app?');
      } finally {
        focus.mockRestore();
        vi.useRealTimers();
      }
    });

    it('keeps the run button busy while the code is being prepared', () => {
      createReviewSession.mockReturnValue(new Subject());
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();

      prepareButton()?.click();
      fixture.detectChanges();

      const busy = prepareButton();
      expect(busy?.disabled).toBe(true);
      expect(busy?.textContent).toContain('Preparando la ejecución...');
      expect(openDeepLink).not.toHaveBeenCalled();
    });

    it('tells a failed run request with the shared write copy and lets it retry', () => {
      createReviewSession.mockReturnValue(
        throwError(() => new AttemptReviewSessionError(503, 'x')),
      );
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();

      prepareButton()?.click();
      fixture.detectChanges();

      const text = drawerHost()?.textContent ?? '';
      expect(text).toContain('No pudimos preparar la ejecución');
      expect(text).toContain('Abrir la ejecución: el servidor tuvo un problema.');
      expect(openDeepLink).not.toHaveBeenCalled();
    });

    it('offers another code once the current one expires', () => {
      createReviewSession.mockReturnValue(of(SESSION));
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();

      prepareButton()?.click();
      fixture.detectChanges();
      actionComponent().expired.emit();
      fixture.detectChanges();

      const text = drawerHost()?.textContent ?? '';
      expect(text).toContain('El código venció');
      expect(text).toContain('Generar otro código');
    });

    it('resets the desktop session when another attempt is reviewed', () => {
      createReviewSession.mockReturnValue(of(SESSION));
      mockAttempts.set([attemptWithStatus('SUBMITTED')]);
      fixture.detectChanges();
      reviewButton()?.click();
      mockReviewPackage.set(REVIEW_PACKAGE);
      fixture.detectChanges();
      prepareButton()?.click();
      fixture.detectChanges();
      expect(drawerHost()?.textContent).toContain('7KQX-M2XP');

      mockReviewPackage.set(null);
      fixture.detectChanges();
      reviewButton()?.click();
      fixture.detectChanges();

      expect(drawerHost()?.textContent).not.toContain('7KQX-M2XP');
      expect(prepareButton()).toBeNull();
    });
  });
});
