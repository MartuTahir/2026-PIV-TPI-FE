import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap } from '@angular/router';

import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RankingRow } from '../../data-access/ranking.models';
import { avatarConfigMock, CURRENT_STUDENT_ID } from '../../data-access/mocks/ranking.seed';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { StudentBadge, StudentBadges } from '../../../roadmap/data-access/badges/badges.models';
import { RoadmapDataPort } from '../../../roadmap/data-access/roadmap/roadmap-data.port';
import { RankingDetailComponent } from './ranking-detail.component';

interface RankingDetailInternals {
  earnedBadges: () => StudentBadge[];
}

interface BadgesDataPortMock {
  getCatalog: ReturnType<typeof vi.fn>;
  getStudentBadges: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
}

interface RoadmapDataPortMock {
  getProgress: ReturnType<typeof vi.fn>;
}

interface MockUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

describe('RankingDetailComponent', () => {
  let fixture: ComponentFixture<RankingDetailComponent>;
  let component: RankingDetailComponent;
  let badgesDataMock: BadgesDataPortMock;
  let roadmapDataMock: RoadmapDataPortMock;
  let currentUserSignal: WritableSignal<MockUser | null>;
  let paramMap$: BehaviorSubject<ParamMap>;

  const COHORT_ID = 'test-cohort-uuid';
  const MOCK_ROW: RankingRow = {
    studentId: 'student-1',
    name: 'Ana',
    lastName: 'García',
    fileNumber: '12345',
    position: 1,
    xpTotal: 1450,
    avatar: avatarConfigMock('student-1'),
    badges: 1,
    lives: 3,
    coins: 120,
    completedExercises: 10,
    lostLives: 0,
    percentile: 95,
    nodeLevel: 10,
    zone: 'none',
    mandatoryPassedPct: 100,
  };

  const MOCK_STUDENT_BADGES: StudentBadges = {
    earned: [
      {
        badgeId: 'b-1',
        code: 'GENERIC_STAR',
        name: 'Super Star',
        description: 'First star',
        type: 'CROSS_CUTTING',
        grantedIn: '2026-10-01',
      },
    ],
    pending: [],
  };

  beforeEach(async () => {
    currentUserSignal = signal<MockUser | null>({
      id: 'student-1',
      email: 'ana@example.com',
      firstName: 'Ana',
      lastName: 'García',
      role: 'STUDENT',
    });

    paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({ courseId: COHORT_ID }));

    badgesDataMock = {
      getCatalog: vi.fn(() => of([])),
      getStudentBadges: vi.fn(() => of(MOCK_STUDENT_BADGES)),
      create: vi.fn(),
    };

    roadmapDataMock = {
      getProgress: vi.fn(() => of({ currentStreak: 4, maxStreak: 9 })),
    };

    await TestBed.configureTestingModule({
      imports: [RankingDetailComponent],
      providers: [
        provideSpanishI18n(),
        { provide: BadgesDataPort, useValue: badgesDataMock },
        { provide: RoadmapDataPort, useValue: roadmapDataMock },
        {
          provide: AuthService,
          useValue: {
            currentUser: currentUserSignal,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            queryParamMap: of(convertToParamMap({})),
            snapshot: {
              paramMap: convertToParamMap({ courseId: COHORT_ID }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RankingDetailComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('row', MOCK_ROW);
    fixture.componentRef.setInput('total', 30);
    fixture.detectChanges();
  });

  it('renders student detail HUD and fetches badges for the logged-in student using courseCohortId and real studentId', () => {
    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith(COHORT_ID, 'student-1');

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    expect(compiled.textContent).toContain('Legajo 12345');
    const comp = component as unknown as RankingDetailInternals;
    expect(comp.earnedBadges().length).toBe(1);
    expect(comp.earnedBadges()[0].badgeId).toBe('b-1');
  });

  it('fetches progress and passes current/max streak to the streak HUD for the logged-in student', () => {
    expect(roadmapDataMock.getProgress).toHaveBeenCalledWith('student-1', COHORT_ID);

    const streak = (
      component as unknown as { streakData: () => { current: number; max: number } | null }
    ).streakData();
    expect(streak).toEqual({ current: 4, max: 9 });
  });

  it('does not fetch progress for another student row when the session is a student', () => {
    roadmapDataMock.getProgress.mockClear();

    const otherFixture = TestBed.createComponent(RankingDetailComponent);
    otherFixture.componentRef.setInput('row', { ...MOCK_ROW, studentId: 'stu-99' });
    otherFixture.componentRef.setInput('total', 30);
    otherFixture.detectChanges();

    expect(roadmapDataMock.getProgress).not.toHaveBeenCalled();
  });

  it('fetches the streak of the student a teacher opens, by the id of that row', () => {
    currentUserSignal.set({ ...currentUserSignal()!, id: 'prof-1', role: 'teacher' });
    roadmapDataMock.getProgress.mockClear();

    const staffFixture = TestBed.createComponent(RankingDetailComponent);
    staffFixture.componentRef.setInput('row', { ...MOCK_ROW, studentId: 'stu-07' });
    staffFixture.componentRef.setInput('total', 30);
    staffFixture.detectChanges();

    expect(roadmapDataMock.getProgress).toHaveBeenCalledWith('stu-07', COHORT_ID);
    expect(
      (staffFixture.componentInstance as unknown as { streakData: () => unknown }).streakData(),
    ).toEqual({ current: 4, max: 9 });
  });

  it('renders the streak HUD with the real current and best streak of the logged-in student', () => {
    const streak = (fixture.nativeElement as HTMLElement).querySelector(
      'app-streak generic-streak-flame',
    );

    expect(streak).toBeTruthy();
    expect(streak?.getAttribute('aria-label')).toBe('4 días de racha. Racha máxima: 9 días');
  });

  it('shows "streak unavailable" for a row a student cannot read, instead of a false no-streak', () => {
    const otherFixture = TestBed.createComponent(RankingDetailComponent);
    otherFixture.componentRef.setInput('row', { ...MOCK_ROW, studentId: 'stu-99' });
    otherFixture.componentRef.setInput('total', 30);
    otherFixture.detectChanges();

    const compiled = otherFixture.nativeElement as HTMLElement;
    // The flame is not rendered at all: an unknown streak is not a zero streak.
    expect(compiled.querySelector('app-streak generic-streak-flame')).toBeNull();
    expect(compiled.textContent).toContain('Racha no disponible');
  });

  it('shows "streak unavailable" when the progress request fails, instead of a false no-streak', () => {
    roadmapDataMock.getProgress.mockReturnValue(
      throwError(() => new Error('progress unavailable')),
    );

    const failingFixture = TestBed.createComponent(RankingDetailComponent);
    failingFixture.componentRef.setInput('row', MOCK_ROW);
    failingFixture.componentRef.setInput('total', 30);
    failingFixture.detectChanges();

    const compiled = failingFixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-streak generic-streak-flame')).toBeNull();
    expect(compiled.textContent).toContain('Racha no disponible');
  });

  it('shows the loading state while the streak request is in flight, before the flame appears', () => {
    // A plain Subject does not emit on subscription, so the request stays "in flight" and the
    // `startWith` loading state is the one on screen until the data arrives.
    const progress$ = new Subject<{ currentStreak: number; maxStreak: number }>();
    roadmapDataMock.getProgress.mockReturnValue(progress$);

    const loadingFixture = TestBed.createComponent(RankingDetailComponent);
    loadingFixture.componentRef.setInput('row', MOCK_ROW);
    loadingFixture.componentRef.setInput('total', 30);
    loadingFixture.detectChanges();

    const compiled = loadingFixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-streak generic-streak-flame')).toBeNull();
    expect(compiled.textContent).toContain('Cargando racha');

    progress$.next({ currentStreak: 6, maxStreak: 10 });
    progress$.complete();
    loadingFixture.detectChanges();

    expect(compiled.querySelector('app-streak generic-streak-flame')).toBeTruthy();
    expect(compiled.textContent).not.toContain('Cargando racha');
  });

  it('hands the real current streak to the institutional flame, lit and with its days', () => {
    const flame = (fixture.nativeElement as HTMLElement).querySelector('generic-streak-flame');

    expect(flame).toBeTruthy();
    expect(flame?.classList.contains('inactive')).toBe(false);
    expect(flame?.textContent).toContain('4');
    expect(flame?.textContent).toContain('días');
  });

  it('shows the best streak as a counter next to the flame, and hides it when there is none', () => {
    const best = (fixture.nativeElement as HTMLElement).querySelector('app-streak .streak-max');

    expect(best?.textContent).toBe('9');

    // Own row whose best streak is zero: the flame shows but the counter is omitted.
    roadmapDataMock.getProgress.mockReturnValue(of({ currentStreak: 0, maxStreak: 0 }));
    const ownFixture = TestBed.createComponent(RankingDetailComponent);
    ownFixture.componentRef.setInput('row', MOCK_ROW);
    ownFixture.componentRef.setInput('total', 30);
    ownFixture.detectChanges();

    expect(
      (ownFixture.nativeElement as HTMLElement).querySelector('app-streak .streak-max'),
    ).toBeNull();
  });

  it('identifies the logged-in student and fetches their badges, and not CURRENT_STUDENT_ID when they differ (T-14.3)', () => {
    currentUserSignal.set({ ...currentUserSignal()!, id: 'student-logged-in', role: 'student' });
    badgesDataMock.getStudentBadges.mockClear();

    const mockSeedRow: RankingRow = {
      ...MOCK_ROW,
      studentId: CURRENT_STUDENT_ID,
    };

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', mockSeedRow);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).not.toHaveBeenCalled();

    const loggedInRow: RankingRow = {
      ...MOCK_ROW,
      studentId: 'student-logged-in',
    };
    newFixture.componentRef.setInput('row', loggedInRow);
    newFixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith(COHORT_ID, 'student-logged-in');
  });

  it('fetches the badges of the student a teacher opens, by the id of that row', () => {
    currentUserSignal.set({ ...currentUserSignal()!, id: 'prof-1', role: 'teacher' });
    badgesDataMock.getStudentBadges.mockClear();

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', { ...MOCK_ROW, studentId: 'stu-07' });
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith(COHORT_ID, 'stu-07');
    expect((newFixture.nativeElement as HTMLElement).textContent).toContain('Insignias obtenidas');
  });

  it('does NOT fetch the badges of another student for a student session (e.g. stu-07)', () => {
    badgesDataMock.getStudentBadges.mockClear();

    const otherRow: RankingRow = {
      ...MOCK_ROW,
      studentId: 'stu-07',
      name: 'Carlos',
      lastName: 'Pérez',
    };

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', otherRow);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).not.toHaveBeenCalled();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Carlos Pérez');
    expect(compiled.textContent).toContain(
      'Las insignias de otros alumnos todavía no están disponibles',
    );
    // Audit grid should display '—' instead of asserting 0 badges
    expect(compiled.textContent).toContain('—');
  });

  it('an earned badge says why it was earned, not only when', () => {
    badgesDataMock.getStudentBadges.mockReturnValue(
      of({
        earned: [
          {
            ...MOCK_STUDENT_BADGES.earned[0],
            criterion: 'SECTION_NO_LIVES_LOST',
            grantedIn: '2026-10-12T15:00:00Z',
          },
        ],
        pending: [],
      }),
    );
    fixture.componentRef.setInput('row', { ...fixture.componentInstance.row() });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sección completada sin perder vidas · Obtenida el 12/10/2026',
    );
  });

  it('displays GenericEmptyState with retry button when getStudentBadges fails (e.g. 403 or 500)', () => {
    badgesDataMock.getStudentBadges = vi.fn(() =>
      throwError(() => new Error('500 Internal Server Error')),
    );

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    // Error state title rendered in GenericEmptyState
    expect(compiled.textContent).toContain('No se pudieron cargar las insignias');
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();

    const newComp = newFixture.componentInstance as unknown as RankingDetailInternals;
    expect(newComp.earnedBadges()).toEqual([]);

    // Clicking retry attempts to fetch again
    badgesDataMock.getStudentBadges = vi.fn(() => of(MOCK_STUDENT_BADGES));
    const retryBtn = compiled.querySelector<HTMLButtonElement>('generic-empty-state button');
    expect(retryBtn).toBeTruthy();
    retryBtn?.click();
    newFixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith(COHORT_ID, 'student-1');
  });

  it('displays GenericEmptyState when student has no earned badges', () => {
    badgesDataMock.getStudentBadges = vi.fn(() => of({ earned: [], pending: [] }));

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Todavía no hay insignias obtenidas en este curso');
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
  });

  it('displays pending badges as locked in the UI kit showcase, with their criterion', () => {
    badgesDataMock.getStudentBadges = vi.fn(() =>
      of({
        earned: [],
        pending: [
          {
            badgeId: 'p-1',
            code: 'GENERIC_STAR',
            name: 'Hito de XP',
            description: 'Primer hito',
            type: 'CROSS_CUTTING',
            criterion: 'MIN_XP',
            valueCriterion: 500,
          },
        ],
      }),
    );

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Hito de XP');
    expect(compiled.textContent).toContain('XP mínimo acumulado: 500');
    expect(compiled.textContent).toContain('Insignias pendientes');
    // The showcase greys out locked badges and adds a text chip, so it is not conveyed by colour alone.
    expect(compiled.querySelector('generic-badge-showcase .locked')).toBeTruthy();
    expect(compiled.textContent).toContain('Bloqueada');
  });

  it('displays earned badges with their name and translated award date', () => {
    badgesDataMock.getStudentBadges = vi.fn(() =>
      of({
        earned: [
          {
            badgeId: 'e-1',
            code: 'GENERIC_STAR',
            name: 'Super Estrella',
            description: 'Desc',
            type: 'CROSS_CUTTING',
            grantedIn: '2026-10-01T12:00:00Z',
          },
        ],
        pending: [],
      }),
    );

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Super Estrella');
    expect(compiled.textContent).toContain('Obtenida el 01/10/2026');
    expect(compiled.querySelector('generic-badge-showcase .locked')).toBeNull();
  });

  it('reactively updates courseCohortId when route param changes', () => {
    badgesDataMock.getStudentBadges.mockClear();

    paramMap$.next(convertToParamMap({ courseId: 'cohort-next-456' }));
    fixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith('cohort-next-456', 'student-1');
  });

  it('does not request badges nor claim "no badges" when the route has no course', () => {
    badgesDataMock.getStudentBadges.mockClear();

    paramMap$.next(convertToParamMap({}));
    fixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).not.toHaveBeenCalled();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Abrí el ranking desde uno de tus cursos');
    expect(text).not.toContain('No se pudieron cargar las insignias');
    expect(text).not.toContain('Todavía no hay insignias obtenidas en este curso');
  });

  it('treats an empty courseId like a missing course', () => {
    badgesDataMock.getStudentBadges.mockClear();

    paramMap$.next(convertToParamMap({ courseId: '' }));
    fixture.detectChanges();

    expect(badgesDataMock.getStudentBadges).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Abrí el ranking desde uno de tus cursos',
    );
  });

  describe('in SCORE mode (T-45.11)', () => {
    it('shows average score stat card when score is available', () => {
      fixture.componentRef.setInput('order', 'SCORE');
      fixture.componentRef.setInput('row', { ...MOCK_ROW, avgScore: 92.5 });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Promedio de notas');
      expect(text).toContain('92.5');
    });

    it('shows "Sin nota" placeholder when avgScore is null', () => {
      fixture.componentRef.setInput('order', 'SCORE');
      fixture.componentRef.setInput('row', { ...MOCK_ROW, avgScore: null });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Promedio de notas');
      expect(text).toContain('Sin nota');
    });

    it('displays score gap in SCORE mode', () => {
      fixture.componentRef.setInput('order', 'SCORE');
      fixture.componentRef.setInput('gap', { kind: 'behind', position: 1, score: 3.5 });
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('3.5 puntos de nota');
    });
  });
});
