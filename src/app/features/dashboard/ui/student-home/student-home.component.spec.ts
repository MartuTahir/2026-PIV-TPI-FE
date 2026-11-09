<<<<<<< HEAD
=======
import { AttemptLifeOutcomeService } from '../../../challenges/data-access/attempt-life-outcome.service';
import { AttemptLifeOutcomeState } from '../../../challenges/data-access/attempt-life-outcome.models';
>>>>>>> origin/develop
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppearanceService } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
<<<<<<< HEAD
=======
import { MascotVisibilityService } from '../../../../core/mascot/mascot-visibility.service';
import type { MascotKind } from '../../../../core/mascot/mascot.models';
>>>>>>> origin/develop
import { MyAttempt, MyAttemptsQuery } from '../../../challenges/data-access/my-attempts.models';
import { MyAttemptsService } from '../../../challenges/data-access/my-attempts.service';
import { CourseCohortItem } from '../../../courses/data-access/course-cohort.models';
import { CourseStudentStatsService } from '../../../courses/data-access/course-student-stats.service';
import { StudentCourseStats } from '../../../courses/data-access/student-courses.models';
import { AttendanceService } from '../../../courses/data-access/attendance/attendance.service';
import { SurveysService } from '../../../courses/data-access/surveys.service';
import { CourseAuctionsStudentService } from '../../../marketplace/data-access/course-auctions-student.service';
import { CourseGoalsStudentService } from '../../../marketplace/data-access/course-goals-student.service';
import { RankingDataPort } from '../../../ranking/data-access/ranking-data.port';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import type { StudentBadges } from '../../../roadmap/data-access/badges/badges.models';
import { StudentProgressService } from '../../data-access/student-progress.service';
import { StudentHomeComponent } from './student-home.component';

function attempt(status: string, overrides: Partial<MyAttempt> = {}): MyAttempt {
  return {
    challengeId: 'challenge-1',
    courseId: 'cohort-1',
    title: 'Verdadero o Falso',
    type: 'THEORETICAL',
    detail: { attemptId: 'attempt-1', status, score: 90, effectiveScore: 90 },
    ...overrides,
  } as MyAttempt;
}

const cohort = (id: string, name: string): CourseCohortItem =>
  ({
    id,
    courseBaseName: name,
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
  }) as CourseCohortItem;

const stat = (level: number, currentXp: number, levelXp: number): StudentCourseStats => ({
  lives: 3,
  maxLives: 3,
  coins: 100,
  xp: currentXp,
  level,
  currentXp,
  levelXp,
});

function resourceOf<T>(value: T): object {
  return {
    hasValue: (): boolean => true,
    value: (): T => value,
    isLoading: (): boolean => false,
    error: (): null => null,
  };
}

describe('StudentHomeComponent', () => {
  let fixture: ComponentFixture<StudentHomeComponent>;
  let history: MyAttempt[];
  let open: MyAttempt[];
  let stats: Map<string, StudentCourseStats>;
  let saved: Map<string, string>;
<<<<<<< HEAD
=======
  const appMascot = signal<MascotKind>('ROBOT');
>>>>>>> origin/develop

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function render(cohorts: CourseCohortItem[]): void {
    TestBed.configureTestingModule({
      imports: [StudentHomeComponent],
      providers: [
<<<<<<< HEAD
        provideRouter([]),
=======
        {
          provide: AttemptLifeOutcomeService,
          useValue: {
            resolve: (attemptId: string): Observable<AttemptLifeOutcomeState> =>
              of({
                kind: 'confirmed',
                attemptId,
                status: 'CONFIRMED_NO_LOSS',
                outcome: 'no-loss',
                lifeDelta: 0,
                reason: null,
                resultRevision: 1,
                confirmedAt: null,
              }),
          },
        },
        provideRouter([]),
        { provide: MascotVisibilityService, useValue: { appMascot } },
>>>>>>> origin/develop
        provideSpanishI18n(),
        { provide: AppearanceService, useValue: { appearance: signal('arcade') } },
        {
          provide: OrganizationScopedStorageService,
          useValue: {
            getItem: (_feature: string, key: string): string | null => saved.get(key) ?? null,
            setItem: (_feature: string, key: string, value: string): void => {
              saved.set(key, value);
            },
          },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'student-1' }) } },
        {
          provide: CourseStudentStatsService,
          useValue: { statsByCourse: signal(stats), isLoading: signal(false) },
        },
        {
          provide: MyAttemptsService,
          useValue: {
            resource: (query: () => MyAttemptsQuery): object =>
              resourceOf({
                data: query().status
                  ? open.filter(item => item.detail.status === query().status)
                  : history,
              }),
          },
        },
        {
          provide: StudentProgressService,
          useValue: { progressResource: (): object => resourceOf({ currentStreak: 5 }) },
        },
        {
          provide: SurveysService,
          useValue: { pendingSurveysResource: (): object => resourceOf([]) },
        },
        {
          provide: CourseAuctionsStudentService,
          useValue: { openAuctions: (): object => resourceOf([]) },
        },
        {
          provide: CourseGoalsStudentService,
          useValue: { list: (): object => resourceOf({ content: [] }) },
        },
        {
          provide: AttendanceService,
          useValue: { myHistory: (): object => resourceOf({ flagged: true }) },
        },
        {
          provide: RankingDataPort,
          useValue: { getRanking: (): Observable<null> => of(null) },
        },
        {
          provide: BadgesDataPort,
          useValue: {
            getStudentBadges: (): Observable<StudentBadges> => of({ earned: [], pending: [] }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(StudentHomeComponent);
    fixture.componentRef.setInput('cohorts', cohorts);
    fixture.componentRef.setInput('firstName', 'Ada');
    fixture.detectChanges();
  }

  beforeEach(() => {
    history = [];
    open = [];
    stats = new Map();
    saved = new Map();
<<<<<<< HEAD
=======
    appMascot.set('ROBOT');
>>>>>>> origin/develop
  });

  it('welcomes a student without courses and hides the blocks without data', () => {
    render([]);

    expect(text()).toContain('¡Bienvenido, Ada!');
    expect(text()).not.toContain('Tu progreso');
  });

<<<<<<< HEAD
=======
  it('keeps the robot beside the speech bubble when the organization has one', () => {
    render([cohort('cohort-1', 'Base de Datos')]);

    const hero = (fixture.nativeElement as HTMLElement).querySelector('.hero');
    expect(hero?.querySelector('app-platform-mascot.robot')).not.toBeNull();
    expect(hero?.classList).not.toContain('no-mascot');
  });

  it('gives the whole row to the speech bubble when the organization has no mascot', () => {
    appMascot.set('NONE');
    render([cohort('cohort-1', 'Base de Datos')]);

    const hero = (fixture.nativeElement as HTMLElement).querySelector('.hero');
    expect(hero?.querySelector('app-platform-mascot')).toBeNull();
    expect(hero?.classList).toContain('no-mascot');
    expect(hero?.querySelector('.bubble')).not.toBeNull();
    expect(text()).toContain('¡Ya estás en Base de Datos!');
  });

  it('does the same for the first-course welcome, the other layout of the row', () => {
    appMascot.set('NONE');
    render([]);

    const hero = (fixture.nativeElement as HTMLElement).querySelector('.hero');
    expect(hero?.classList).toContain('first');
    expect(hero?.classList).toContain('no-mascot');
    expect(text()).toContain('¡Bienvenido, Ada!');
  });

>>>>>>> origin/develop
  it('points a student with a course and no attempts to the first challenge', () => {
    render([cohort('cohort-1', 'Base de Datos')]);

    expect(text()).toContain('¡Ya estás en Base de Datos!');
  });

  it('leads with the open attempt and keeps message and level on its course', () => {
    open = [attempt('STARTED', { courseId: 'cohort-1' })];
    history = open;
    stats = new Map([
      ['cohort-1', stat(2, 38, 350)],
      ['cohort-2', stat(4, 650, 700)],
    ]);
    render([cohort('cohort-1', 'Programación 4'), cohort('cohort-2', 'Programacion 5')]);

    expect(text()).toContain('Verdadero o Falso a medias');
    expect(text()).toContain('sumando XP en Programación 4');
  });

  it('leads with an attempt still provisioning, as it can be resumed', () => {
    open = [attempt('PROVISIONING', { courseId: 'cohort-1' })];
    history = open;
    render([cohort('cohort-1', 'Programación 4')]);

    expect(text()).toContain('Verdadero o Falso a medias');
  });

  it('opens the attempt from the main action', () => {
    open = [attempt('STARTED')];
    render([cohort('cohort-1', 'Programación 4')]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.bubble button')?.click();

    const router = TestBed.inject(Router);
    expect(navigate).toHaveBeenCalledWith(
      router.createUrlTree(['/', 'challenges', 'theoretical', 'attempts', 'attempt-1'], {
        queryParams: { courseId: 'cohort-1' },
      }),
    );
  });

  it('talks about the course closest to the next level when nothing is pending', () => {
    history = [attempt('COMPLETED')];
    stats = new Map([
      ['cohort-1', stat(2, 38, 350)],
      ['cohort-2', stat(4, 650, 700)],
    ]);
    render([cohort('cohort-1', 'Programación 4'), cohort('cohort-2', 'Programacion 5')]);

    expect(text()).toContain('Estás a 50 XP del próximo nivel');
    const levels = (fixture.nativeElement as HTMLElement).querySelectorAll('.levels strong');
    expect(levels[0].textContent).toBe('Programacion 5');
  });

  it('shows each result with its course', () => {
    history = [attempt('COMPLETED')];
    render([cohort('cohort-1', 'Base de Datos')]);

    const rows = (fixture.nativeElement as HTMLElement).querySelector('.rows')?.textContent;
    expect(rows).toContain('Base de Datos');
    expect(rows).toContain('90 / 100');
  });

  it('celebrates a level up once, ahead of the open attempt', () => {
    open = [attempt('STARTED')];
    stats = new Map([['cohort-1', stat(5, 10, 800)]]);
    saved.set('seen-levels', JSON.stringify({ 'cohort-1': 4 }));
    render([cohort('cohort-1', 'Programación 4')]);

    expect(text()).toContain('¡Subiste al nivel 5 en Programación 4!');
    expect(saved.get('seen-levels')).toBe(JSON.stringify({ 'cohort-1': 5 }));
  });

  it('draws ten blocks on the progress rows in the arcade appearance', () => {
    history = [attempt('COMPLETED')];
    stats = new Map([['cohort-1', stat(2, 38, 350)]]);
    render([cohort('cohort-1', 'Programación 4')]);

    const blocks = (fixture.nativeElement as HTMLElement).querySelectorAll('.levels .block');
    expect(blocks.length).toBe(10);
  });

  it('says whether each result passed, in words', () => {
    history = [
      attempt('COMPLETED', {
        detail: { attemptId: 'a', status: 'COMPLETED', score: 0, verdict: 'FAILED' },
      } as Partial<MyAttempt>),
    ];
    render([cohort('cohort-1', 'Base de Datos')]);

    expect((fixture.nativeElement as HTMLElement).querySelector('.rows')?.textContent).toContain(
      'Desaprobado',
    );
  });

  it('links each reminder to where it is solved', () => {
    history = [attempt('COMPLETED')];
    render([cohort('cohort-1', 'Base de Datos')]);

    expect(text()).toContain('Tu asistencia está en riesgo');
  });

  it('walks the tutorial inside the speech bubble and goes back at the end', () => {
    render([]);
    const element = fixture.nativeElement as HTMLElement;
    const lastButton = (): HTMLElement =>
      [...element.querySelectorAll<HTMLElement>('.bubble button')].at(-1)!;

    lastButton().click();
    fixture.detectChanges();
    expect(text()).toContain('Paso 1 de 4');

    for (let step = 0; step < 4; step++) {
      lastButton().click();
      fixture.detectChanges();
    }
    expect(text()).toContain('¡Bienvenido, Ada!');
  });
});
