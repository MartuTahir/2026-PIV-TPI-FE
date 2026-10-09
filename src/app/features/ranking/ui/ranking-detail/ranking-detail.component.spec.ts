import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RankingRow } from '../../data-access/ranking.models';
import { avatarConfigMock } from '../../data-access/mocks/ranking.seed';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { StudentBadge, StudentBadges } from '../../../roadmap/data-access/badges/badges.models';
import { RankingDetailComponent } from './ranking-detail.component';

interface RankingDetailInternals {
  earnedBadges: () => StudentBadge[];
}

interface BadgesDataPortMock {
  getCatalog: ReturnType<typeof vi.fn>;
  getStudentBadges: ReturnType<typeof vi.fn>;
  create: ReturnType<typeof vi.fn>;
}

describe('RankingDetailComponent', () => {
  let fixture: ComponentFixture<RankingDetailComponent>;
  let component: RankingDetailComponent;
  let badgesDataMock: BadgesDataPortMock;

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
    badgesDataMock = {
      getCatalog: vi.fn(() => of([])),
      getStudentBadges: vi.fn(() => of(MOCK_STUDENT_BADGES)),
      create: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RankingDetailComponent],
      providers: [
        provideSpanishI18n(),
        { provide: BadgesDataPort, useValue: badgesDataMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string): string | null => (key === 'courseId' ? COHORT_ID : null),
              },
              queryParamMap: { get: (): string | null => null },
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

  it('renders student detail HUD and fetches badges using courseCohortId and studentId', () => {
    expect(badgesDataMock.getStudentBadges).toHaveBeenCalledWith(COHORT_ID, 'student-1');

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    expect(compiled.textContent).toContain('Legajo 12345');
    const comp = component as unknown as RankingDetailInternals;
    expect(comp.earnedBadges().length).toBe(1);
    expect(comp.earnedBadges()[0].badgeId).toBe('b-1');
  });

  it('gracefully degrades to empty badges without throwing when getStudentBadges fails (e.g. 403)', () => {
    badgesDataMock.getStudentBadges = vi.fn(() => throwError(() => new Error('403 Forbidden')));

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    const newComp = newFixture.componentInstance as unknown as RankingDetailInternals;
    expect(newComp.earnedBadges()).toEqual([]);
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
            grantedIn: '2026-10-01T00:00:00Z',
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
});
