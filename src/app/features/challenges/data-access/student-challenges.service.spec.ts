import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { CoursesService } from '../../courses/data-access/courses.service';
import { MyCohortSummary } from '../../courses/data-access/course-cohort.models';
import { ChallengesService } from './challenges.service';
import { StudentChallengesService } from './student-challenges.service';
import { StudentChallengeItem } from '../types/student-challenges.models';

describe('StudentChallengesService', () => {
  let service: StudentChallengesService;
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let coursesServiceMock: { getMyCohorts: ReturnType<typeof vi.fn> };
  let challengesServiceMock: { getOwnChallenges: ReturnType<typeof vi.fn> };

  const MOCK_COHORTS: MyCohortSummary[] = [
    {
      id: 'cohort-1',
      courseBaseName: 'Programación IV',
      startDate: '2026-03-01',
      endDate: '2026-12-15',
      status: 'ACTIVE',
    },
  ];

  beforeEach(() => {
    routerMock = {
      navigate: vi.fn().mockResolvedValue(true),
    };
    coursesServiceMock = {
      getMyCohorts: vi.fn().mockReturnValue(of(MOCK_COHORTS)),
    };
    challengesServiceMock = {
      getOwnChallenges: vi
        .fn()
        .mockReturnValue(of({ content: [], totalElements: 0, totalPages: 0, page: 0, size: 10 })),
    };

    const injector = Injector.create({
      providers: [
        { provide: CoursesService, useValue: coursesServiceMock },
        { provide: ChallengesService, useValue: challengesServiceMock },
        { provide: Router, useValue: routerMock },
      ],
    });

    service = runInInjectionContext(injector, () => new StudentChallengesService());
  });

  it('fetches cohorts for the student', () => {
    let result: MyCohortSummary[] = [];
    service.getStudentCohorts().subscribe(cohorts => {
      result = cohorts;
    });
    expect(result).toHaveLength(1);
    expect(result[0].courseBaseName).toBe('Programación IV');
  });

  it('returns fallback challenges if server challenges are empty', () => {
    let result: StudentChallengeItem[] = [];
    service.getStudentChallenges(MOCK_COHORTS).subscribe(items => {
      result = items;
    });
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].cohortName).toBe('Programación IV');
  });

  it('navigates to practical attempt for PRACTICAL challenges', () => {
    const item: StudentChallengeItem = {
      id: 'p-1',
      cohortId: 'cohort-1',
      cohortName: 'Prog IV',
      title: 'Prueba',
      description: null,
      type: 'PRACTICAL',
      difficulty: 'BASIC',
      mandatory: true,
      dueDate: null,
      status: 'PENDING',
      score: null,
      approvalThreshold: 60,
      retries: 2,
      retriesUsed: 0,
      coinsReward: 10,
      xpReward: 50,
      attemptId: 'att-123',
    };

    service.openChallenge(item);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-123']);
  });

  it('navigates to theoretical attempt for THEORETICAL challenges', () => {
    const item: StudentChallengeItem = {
      id: 't-1',
      cohortId: 'cohort-1',
      cohortName: 'Prog IV',
      title: 'Prueba Teórica',
      description: null,
      type: 'THEORETICAL',
      difficulty: 'BASIC',
      mandatory: false,
      dueDate: null,
      status: 'PENDING',
      score: null,
      approvalThreshold: 60,
      retries: 2,
      retriesUsed: 0,
      coinsReward: 10,
      xpReward: 50,
      attemptId: 'att-quiz-456',
    };

    service.openChallenge(item);
    expect(routerMock.navigate).toHaveBeenCalledWith([
      '/challenges/theoretical/attempts',
      'att-quiz-456',
    ]);
  });
});
