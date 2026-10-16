import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BadgesDataPort } from '../../../roadmap/data-access/badges/badges-data.port';
import { avatarConfigMock } from '../../data-access/mocks/ranking.seed';
import { RankingDataPort } from '../../data-access/ranking-data.port';
import type { StaffRankingView } from '../../data-access/ranking.models';
import { RankingPanelComponent } from './ranking-panel.component';

describe('RankingPanelComponent', () => {
  let fixture: ComponentFixture<RankingPanelComponent>;
  let rankingPortMock: { getRanking: ReturnType<typeof vi.fn> };

  const viewCourse1: StaffRankingView = {
    role: 'TEACHER',
    rows: [
      {
        studentId: 's-1',
        position: 1,
        name: 'Ana',
        lastName: 'García',
        fileNumber: '111',
        avatar: avatarConfigMock('s-1'),
        xpTotal: 1000,
        nodeLevel: 2,
        percentile: 90,
        zone: 'p90',
        badges: 2,
        lives: 3,
        coins: 50,
        lostLives: 0,
        completedExercises: 5,
        mandatoryPassedPct: 100,
      },
    ],
    cutoffs: null,
    totalEnrolled: 1,
  };

  const viewCourse2: StaffRankingView = {
    role: 'TEACHER',
    rows: [
      {
        studentId: 's-2',
        position: 1,
        name: 'Beto',
        lastName: 'López',
        fileNumber: '222',
        avatar: avatarConfigMock('s-2'),
        xpTotal: 800,
        nodeLevel: 1,
        percentile: 80,
        zone: 'none',
        badges: 1,
        lives: 2,
        coins: 20,
        lostLives: 1,
        completedExercises: 3,
        mandatoryPassedPct: 80,
      },
    ],
    cutoffs: null,
    totalEnrolled: 1,
  };

  beforeEach(async () => {
    rankingPortMock = {
      getRanking: vi.fn((courseId: string) => {
        if (courseId === 'course-1') return of(viewCourse1);
        if (courseId === 'course-2') return of(viewCourse2);
        return of(null);
      }),
    };

    await TestBed.configureTestingModule({
      imports: [RankingPanelComponent],
      providers: [
        provideSpanishI18n(),
        { provide: RankingDataPort, useValue: rankingPortMock },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        {
          provide: BadgesDataPort,
          useValue: {
            getCatalog: vi.fn().mockReturnValue(of([])),
            getStudentBadges: vi.fn().mockReturnValue(of({ earned: [] })),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({})) },
        },
      ],
    }).compileComponents();
  });

  it('shows clear accessible error with UI-KIT empty state when courseId is empty and does not call the port', () => {
    fixture = TestBed.createComponent(RankingPanelComponent);
    fixture.componentRef.setInput('courseId', '');
    fixture.detectChanges();

    expect(rankingPortMock.getRanking).not.toHaveBeenCalled();

    const root = fixture.nativeElement as HTMLElement;
    const emptyState = root.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();
    expect(emptyState?.getAttribute('aria-live')).toBe('polite');
    expect(emptyState?.getAttribute('role')).toBeNull();
    expect(root.textContent).toContain('No se especificó un curso');
    expect(root.textContent).toContain('Es necesario indicar el curso');
  });

  it('fetches and displays ranking data for the given courseId', () => {
    fixture = TestBed.createComponent(RankingPanelComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(rankingPortMock.getRanking).toHaveBeenCalledWith('course-1');
    expect(root.textContent).toContain('Ana');
    expect(root.textContent).not.toContain('Beto');
  });

  it('reacts to courseId changes by fetching and displaying different data for different courses', () => {
    fixture = TestBed.createComponent(RankingPanelComponent);
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Ana');

    fixture.componentRef.setInput('courseId', 'course-2');
    fixture.detectChanges();

    expect(rankingPortMock.getRanking).toHaveBeenCalledWith('course-2');
    expect(root.textContent).toContain('Beto');
    expect(root.textContent).not.toContain('Ana');
  });
});
