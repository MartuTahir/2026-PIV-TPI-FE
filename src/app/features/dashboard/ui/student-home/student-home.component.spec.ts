import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';

import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import { StudentCourseStats } from '../../../courses/data-access/student-courses.models';
import { MyAttempt, MyAttemptsPage } from '../../../challenges/data-access/my-attempts.models';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { StudentHomeComponent } from './student-home.component';

interface RequestLikeMock<T> {
  isLoading: () => boolean;
  error: () => unknown;
  value: () => T | null;
  hasValue: () => boolean;
}

function requestMock<T>(value: T | null, loading = false): RequestLikeMock<T> {
  return {
    isLoading: (): boolean => loading,
    error: (): unknown => null,
    value: (): T | null => value,
    hasValue: (): boolean => value !== null,
  };
}

const attendanceMine = requestMock({ attendancePercent: 100, flagged: false });
const attendanceHistory = requestMock({ summary: { flaggedCount: 0 } });

function attempt(overrides: Partial<MyAttempt> = {}): MyAttempt {
  return {
    challengeId: 'challenge-1',
    courseId: 'cohort-1',
    title: 'Challenge',
    type: 'THEORETICAL',
    detail: {
      attemptId: 'attempt-1',
      status: 'COMPLETED',
      score: 80,
      effectiveScore: 80,
      durationMinutes: 10,
    } as MyAttempt['detail'],
    ...overrides,
  };
}

const cohort = {
  id: 'cohort-1',
  courseBaseName: 'Programacion IV',
  status: 'ACTIVE',
  startDate: '2026-03-01',
  endDate: '2026-07-01',
} as CourseCohortItem;

describe('StudentHomeComponent', () => {
  let fixture: ComponentFixture<StudentHomeComponent>;
  let stats: ReturnType<typeof signal<Map<string, StudentCourseStats>>>;
  let attemptsPage: ReturnType<typeof signal<MyAttemptsPage | null>>;
  let attemptsLoading: ReturnType<typeof signal<boolean>>;
  let attemptsError: ReturnType<typeof signal<unknown>>;
  let attemptsResource: RequestLikeMock<MyAttemptsPage>;
  let attemptsResourceSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    stats = signal(
      new Map<string, StudentCourseStats>([
        [
          'cohort-1',
          { level: 2, xp: 120, currentXp: 20, levelXp: 100, coins: 5, lives: 2, maxLives: 3 },
        ],
      ]),
    );
    attemptsPage = signal(null);
    attemptsLoading = signal(false);
    attemptsError = signal<unknown>(null);
    attemptsResource = {
      isLoading: (): boolean => attemptsLoading(),
      error: (): unknown => attemptsError(),
      value: (): MyAttemptsPage | null => attemptsPage(),
      hasValue: (): boolean => attemptsPage() !== null,
    };
    attemptsResourceSpy = vi.fn(() => attemptsResource);

    await TestBed.configureTestingModule({
      imports: [StudentHomeComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CourseStudentStatsService, useValue: { statsByCourse: stats } },
        {
          provide: MyAttemptsService,
          useValue: { resource: attemptsResourceSpy },
        },
        {
          provide: AttendanceService,
          useValue: {
            myHistory: (): typeof attendanceMine => attendanceMine,
            history: (): typeof attendanceHistory => attendanceHistory,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentHomeComponent);
    fixture.componentRef.setInput('cohorts', [cohort]);
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('reads the results quietly: the card shows its own error with a retry', () => {
    fixture.detectChanges();
    const context = attemptsResourceSpy.mock.calls[0]?.[1] as () => HttpContext;
    expect(context().get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('render_whenThereAreCourses_doesNotShowProgressCardOnDashboard', () => {
    fixture.detectChanges();
    expect(text()).not.toContain('Mi progreso');
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(
      link => link.getAttribute('href'),
    );
    expect(links).not.toContain('/courses/cohort-1/progress');
  });

  it('render_whenThereAreNoCourses_showsTheEmptyState', () => {
    fixture.componentRef.setInput('cohorts', []);
    fixture.detectChanges();
    expect(text()).toContain('Todavía no tenés cursos activos.');
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(
      link => link.getAttribute('href'),
    );
    expect(links).not.toContain('/courses/cohort-1/progress');
  });

  it('completed_whenAttemptsHaveScores_returnsOnlyCompletedOnes', () => {
    attemptsPage.set({
      data: [
        attempt(),
        attempt({
          detail: { attemptId: 'a2', status: 'STARTED', score: null } as MyAttempt['detail'],
        }),
      ],
    } as unknown as MyAttemptsPage);
    const component = fixture.componentInstance as unknown as {
      completed(): MyAttempt[];
      inProgress(): MyAttempt[];
    };
    expect(component.completed().map(item => item.detail.attemptId)).toEqual(['attempt-1']);
    expect(component.inProgress().map(item => item.detail.attemptId)).toEqual(['a2']);
  });

  it('inProgress_whenAttemptsAreStarted_returnsThem', () => {
    attemptsPage.set({
      data: [
        attempt({
          detail: { attemptId: 'a2', status: 'STARTED', score: null } as MyAttempt['detail'],
        }),
        attempt({
          detail: { attemptId: 'a3', status: 'PROVISIONING', score: null } as MyAttempt['detail'],
        }),
      ],
    } as unknown as MyAttemptsPage);
    const component = fixture.componentInstance as unknown as {
      inProgress(): MyAttempt[];
    };
    expect(component.inProgress().map(item => item.detail.attemptId)).toEqual(['a2', 'a3']);
  });

  it('attemptRoute_whenTheActionHasQueryParams_returnsUndefined', () => {
    const component = fixture.componentInstance as unknown as {
      attemptRoute(item: MyAttempt): string | undefined;
      attemptNeedsNavigation(item: MyAttempt): boolean;
    };
    const practical = attempt({ type: 'PRACTICAL' });
    expect(component.attemptRoute(practical)).toBeUndefined();
    expect(component.attemptNeedsNavigation(practical)).toBe(true);
  });

  it('attemptRoute_whenTheActionHasNoQueryParams_returnsItsUrl', () => {
    const component = fixture.componentInstance as unknown as {
      attemptRoute(item: MyAttempt): string | undefined;
      attemptNeedsNavigation(item: MyAttempt): boolean;
    };
    const started = attempt({
      type: 'PRACTICAL',
      detail: { attemptId: 'a2', status: 'STARTED', score: null } as MyAttempt['detail'],
    });
    expect(component.attemptRoute(started)).toBe('/challenges/practical/attempts/a2');
    expect(component.attemptNeedsNavigation(started)).toBe(false);
  });

  it('inProgressRow_whenTheTheoreticalAttemptCarriesItsCourse_resumesItOnClick', () => {
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    attemptsPage.set({
      data: [
        attempt({
          detail: { attemptId: 'a2', status: 'STARTED', score: null } as MyAttempt['detail'],
        }),
      ],
    } as unknown as MyAttemptsPage);
    fixture.detectChanges();

    const row = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-list-item'),
    ).find(item => item.textContent?.includes('Continuar'));
    const target = row?.querySelector<HTMLElement>('button, a, [role="button"]');
    expect(target).toBeTruthy();
    target?.click();

    expect(navigateByUrl).toHaveBeenCalledWith(
      router.createUrlTree(['/', 'challenges', 'theoretical', 'attempts', 'a2'], {
        queryParams: { courseId: 'cohort-1' },
      }),
    );
  });

  it('attemptRoute_whenThereIsNoAction_fallsBackToAttempts', () => {
    const component = fixture.componentInstance as unknown as {
      attemptRoute(item: MyAttempt): string | undefined;
    };
    expect(component.attemptRoute(attempt({ type: null }))).toBe('/attempts');
  });

  it('openAttempt_whenThereIsNoAction_doesNotNavigate', () => {
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      openAttempt(item: MyAttempt): void;
    };
    component.openAttempt(attempt({ type: null }));
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('openAttempt_whenTheActionHasNoQueryParams_navigatesToItsUrl', () => {
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      openAttempt(item: MyAttempt): void;
    };
    component.openAttempt(attempt({ courseId: '' }));
    expect(navigateByUrl).toHaveBeenCalledWith('/challenges/theoretical/attempts/attempt-1');
  });

  it('openAttempt_whenTheActionHasQueryParams_buildsTheUrlTree', () => {
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      openAttempt(item: MyAttempt): void;
    };
    component.openAttempt(attempt({ type: 'PRACTICAL' }));
    expect(navigateByUrl).toHaveBeenCalledWith(
      router.createUrlTree(['/', 'attempts', 'attempt-1', 'review'], {
        queryParams: { challengeId: 'challenge-1' },
      }),
    );
  });

  it('openCourse_whenCalled_navigatesToTheCourseGeneralPage', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      openCourse(cohortId: string): void;
    };
    component.openCourse('cohort-1');
    expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
  });

  it('openRoadmap_whenCalled_navigatesToTheAdventureMode', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = fixture.componentInstance as unknown as {
      openRoadmap(cohortId: string): void;
    };
    component.openRoadmap('cohort-1');
    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'cohort-1']);
  });

  it('attemptsQuery_whenTheResourceAsks_returnsTheFirstPage', () => {
    const query = attemptsResourceSpy.mock.calls[0][0] as () => unknown;
    expect(query()).toEqual({ page: 0, size: 10, search: '', status: '', type: '' });
  });

  it('render_whenTheCourseCardEmits_navigatesToTheCourseOrRoadmap', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    const card = fixture.debugElement.query(By.css('app-student-course-card'));
    const instance = card.componentInstance as {
      opened: { emit(id: string): void };
      openRoadmap: { emit(id: string): void };
    };
    instance.opened.emit('cohort-1');
    instance.openRoadmap.emit('cohort-1');
    expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'cohort-1']);
  });

  it('render_whenTheBrowserKeepsTheRemovedAdventureSwitch_theCardStillOpensTheCourse', () => {
    // The "open in Adventure Mode" switch is gone: a value it saved long ago must not keep
    // sending the student to the roadmap with no way to turn it off.
    const key = 'tpi.courses.card-opens-adventure';
    localStorage.setItem(key, 'true');
    try {
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const stale = TestBed.createComponent(StudentHomeComponent);
      stale.componentRef.setInput('cohorts', [cohort]);
      stale.detectChanges();
      const card = stale.debugElement.query(By.css('app-student-course-card article'));
      (card.nativeElement as HTMLElement).click();
      expect(navigate).toHaveBeenCalledWith(['/courses', 'cohort-1', 'general']);
      expect(navigate).not.toHaveBeenCalledWith(['/roadmap/play', 'cohort-1']);
    } finally {
      localStorage.removeItem(key);
    }
  });

  it('render_whenAListItemEmits_opensTheAttempt', () => {
    attemptsPage.set({ data: [attempt({ type: 'PRACTICAL' })] } as unknown as MyAttemptsPage);
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
    const results = fixture.debugElement.query(
      By.css('section[aria-labelledby="my-results-heading"]'),
    );
    const item = results.query(By.css('generic-list-item'));
    (item.componentInstance as { itemClick: { emit(): void } }).itemClick.emit();
    expect(navigateByUrl).toHaveBeenCalled();
  });

  it('render_whenAttemptsAreLoading_showsTheSkeleton', () => {
    attemptsLoading.set(true);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-skeleton')).not.toBeNull();
    expect(text()).not.toContain('Todavía no tenés intentos para mostrar.');
  });

  it('render_whenAttemptsFail_showsTheUnavailableState', () => {
    attemptsError.set(new Error('boom'));
    fixture.detectChanges();
    expect(text()).toContain('No pudimos cargar estos datos.');
  });

  it('render_whenAttemptsExist_showsCompletedAndInProgressRows', () => {
    attemptsPage.set({
      data: [
        attempt({
          title: null,
          detail: {
            attemptId: 'attempt-1',
            status: 'COMPLETED',
            score: 70,
            effectiveScore: null,
          } as MyAttempt['detail'],
        }),
        attempt({ type: 'PRACTICAL' }),
        attempt({
          title: null,
          detail: { attemptId: 'a3', status: 'STARTED', score: null } as MyAttempt['detail'],
        }),
      ],
    } as unknown as MyAttemptsPage);
    fixture.detectChanges();
    expect(text()).toContain('Desafío sin título');
    expect(text()).toContain('70 / 100');
    expect(text()).toContain('Intento corregido');
    expect(text()).toContain('Continuar intento');
  });
});
