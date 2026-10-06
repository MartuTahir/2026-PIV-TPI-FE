import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';

import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { RankingRow } from '../../data-access/ranking.models';
import { avatarConfigMock } from '../../data-access/mocks/ranking.seed';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { BadgeCatalog, GrantedBadge } from '../../../roadmap/data-access/badges/badges.models';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { RankingDetailComponent } from './ranking-detail.component';

interface RankingDetailInternals {
  earnedBadges: () => BadgeCatalog[];
}

interface BadgesDataPortMock {
  getCatalog: ReturnType<typeof vi.fn>;
  getEarnedByStudent: ReturnType<typeof vi.fn>;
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

  const MOCK_CATALOG: BadgeCatalog[] = [
    {
      badgeId: 'b-1',
      code: 'GENERIC_STAR',
      name: 'Super Star',
      description: 'First star',
      type: 'CROSS_CUTTING',
      origin: 'SYSTEM',
      pendingIcon: false,
    },
  ];

  const MOCK_GRANTED: GrantedBadge[] = [{ badgeId: 'b-1', grantedIn: '2026-10-01' }];

  beforeEach(async () => {
    badgesDataMock = {
      getCatalog: vi.fn(() => of(MOCK_CATALOG)),
      getEarnedByStudent: vi.fn(() => of(MOCK_GRANTED)),
      create: vi.fn(() => of(MOCK_CATALOG[0])),
    };

    const storeMock = {
      courseCohortId: signal(COHORT_ID),
    };

    await TestBed.configureTestingModule({
      imports: [RankingDetailComponent],
      providers: [
        { provide: BadgesDataPort, useValue: badgesDataMock },
        { provide: RoadmapStore, useValue: storeMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (): string | null => null },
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

  it('renders student detail HUD and fetches catalog using courseCohortId', () => {
    expect(badgesDataMock.getCatalog).toHaveBeenCalledWith(COHORT_ID);
    expect(badgesDataMock.getEarnedByStudent).toHaveBeenCalledWith('student-1');

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    expect(compiled.textContent).toContain('Legajo 12345');
    const comp = component as unknown as RankingDetailInternals;
    expect(comp.earnedBadges().length).toBe(1);
    expect(comp.earnedBadges()[0].badgeId).toBe('b-1');
  });

  it('gracefully degrades to empty catalog without throwing when getCatalog fails (e.g. 403)', () => {
    badgesDataMock.getCatalog = vi.fn(() => throwError(() => new Error('403 Forbidden')));

    const newFixture = TestBed.createComponent(RankingDetailComponent);
    newFixture.componentRef.setInput('row', MOCK_ROW);
    newFixture.componentRef.setInput('total', 30);
    newFixture.detectChanges();

    const compiled = newFixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ana García');
    const newComp = newFixture.componentInstance as unknown as RankingDetailInternals;
    expect(newComp.earnedBadges()).toEqual([]);
  });
});
