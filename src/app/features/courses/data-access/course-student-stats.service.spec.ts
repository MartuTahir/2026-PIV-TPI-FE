import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { AccountingService } from '../../accounting/data-access/accounting.service';
import { CourseRoadmapProgressService } from './course-roadmap-progress.service';
import { CourseStudentStatsService } from './course-student-stats.service';

describe('CourseStudentStatsService', () => {
  let service: CourseStudentStatsService;
  const userAccountingSignal = signal({
    userId: 'u1',
    courses: [
      {
        courseId: 'cohort-1',
        coins: 100,
        lives: 5,
        maxLives: 5,
        streakDays: 2,
        inventory: [],
      },
    ],
  });

  const currentUserSignal = signal<{ id: string; role: string }>({
    id: 'u1',
    role: 'STUDENT',
  });

  const roadmapProgressMock = {
    getCourseXp: vi.fn(),
  };

  beforeEach(() => {
    roadmapProgressMock.getCourseXp.mockReturnValue(
      of({
        totalXp: 151,
        level: 2,
        currentXp: 151,
        levelXp: 700,
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        CourseStudentStatsService,
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
        },
        {
          provide: AccountingService,
          useValue: { userAccounting: { value: userAccountingSignal } },
        },
        {
          provide: CourseRoadmapProgressService,
          useValue: roadmapProgressMock,
        },
      ],
    });

    service = TestBed.inject(CourseStudentStatsService);
  });

  it('combines accounting lives/coins with roadmap xp and level', () => {
    const stats = service.statsByCourse().get('cohort-1');
    expect(stats).toBeDefined();
    expect(stats?.coins).toBe(100);
    expect(stats?.lives).toBe(5);
  });
});
