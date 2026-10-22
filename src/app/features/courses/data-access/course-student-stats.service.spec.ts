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
        courseId: 'c1',
        courseName: 'Course 1',
        coins: 100,
        lives: 5,
        maxLives: 5,
      },
    ],
  });

  const roadmapProgressMock = {
    getCourseXp: vi.fn(() =>
      of({
        totalXp: 600,
        level: 2,
        currentXp: 100,
        levelXp: 700,
      }),
    ),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CourseStudentStatsService,
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'u1', role: 'STUDENT' }),
          },
        },
        {
          provide: AccountingService,
          useValue: {
            userAccounting: {
              value: userAccountingSignal,
            },
          },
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
    const stats = service.statsByCourse().get('c1');
    expect(stats).toBeDefined();
    expect(stats?.coins).toBe(100);
    expect(stats?.lives).toBe(5);
  });
});
