import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import type { PendingByContent } from '../../challenges/theoretical-challenges/data-access/manual-correction.models';
import type { CourseCohortItem } from '../../courses/data-access/course-cohort.models';
import {
  cohortProgressEndpoint,
  cohortSummaryEndpoint,
} from '../../courses/data-access/cohort-dashboard.service';
import {
  ProfessorOverviewService,
  challengesToGrade,
  mostUrgentContentId,
} from './professor-overview.service';

const pending = (over: Partial<PendingByContent>): PendingByContent => ({
  contentId: 'content',
  pending: 1,
  nextDueAt: null,
  ...over,
});

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

describe('mostUrgentContentId', () => {
  it('picks the content with the closest deadline', () => {
    const id = mostUrgentContentId([
      pending({ contentId: 'late', nextDueAt: '2026-12-01T00:00:00Z' }),
      pending({ contentId: 'soon', nextDueAt: '2026-11-03T00:00:00Z' }),
      pending({ contentId: 'none' }),
    ]);
    expect(id).toBe('soon');
  });

  it('reads the teacher deadline before the general one', () => {
    const id = mostUrgentContentId([
      pending({ contentId: 'general', nextDueAt: '2026-11-03T00:00:00Z' }),
      pending({
        contentId: 'teacher',
        nextDueAt: '2026-11-20T00:00:00Z',
        nextTeacherDueAt: '2026-11-01T00:00:00Z',
      }),
    ]);
    expect(id).toBe('teacher');
  });

  it('falls back to the first content when none has a deadline', () => {
    expect(
      mostUrgentContentId([pending({ contentId: 'first' }), pending({ contentId: 'second' })]),
    ).toBe('first');
  });

  it('ignores contents with nothing pending, even with a closer deadline', () => {
    const id = mostUrgentContentId([
      pending({ contentId: 'done', pending: 0, nextDueAt: '2026-11-01T00:00:00Z' }),
      pending({ contentId: 'open', nextDueAt: '2026-11-09T00:00:00Z' }),
    ]);
    expect(id).toBe('open');
  });

  it('returns null when nothing waits or the list could not be read', () => {
    expect(mostUrgentContentId([pending({ pending: 0 })])).toBeNull();
    expect(mostUrgentContentId([])).toBeNull();
    expect(mostUrgentContentId(null)).toBeNull();
  });
});

describe('challengesToGrade', () => {
  it('counts each challenge once, however many of its contents wait', () => {
    const count = challengesToGrade([
      pending({ contentId: 'q1', challengeId: 'quiz-a' }),
      pending({ contentId: 'q2', challengeId: 'quiz-a', pending: 3 }),
      pending({ contentId: 'q3', challengeId: 'quiz-b' }),
    ]);
    expect(count).toBe(2);
  });

  it('counts a content without its challenge on its own, and skips the ones with nothing', () => {
    const count = challengesToGrade([
      pending({ contentId: 'alone' }),
      pending({ contentId: 'done', challengeId: 'quiz-a', pending: 0 }),
    ]);
    expect(count).toBe(1);
  });

  it('is null when the list could not be read', () => {
    expect(challengesToGrade(null)).toBeNull();
  });
});

describe('ProfessorOverviewService.overview', () => {
  const cohort = { id: 'c1', courseBaseName: 'Curso 1' } as CourseCohortItem;

  const answers: PendingByContent[] = [
    pending({ contentId: 'content-done', pending: 0, nextDueAt: '2026-11-01T00:00:00Z' }),
    pending({ contentId: 'content-7', pending: 2, nextDueAt: '2026-11-09T00:00:00Z' }),
    pending({ contentId: 'content-9', pending: 1, nextDueAt: '2026-11-12T00:00:00Z' }),
  ];

  const responses = (url: string): unknown => {
    if (url === cohortSummaryEndpoint('c1')) {
      return { enrollments: { byStatus: { PENDING: 0 } } };
    }
    if (url === cohortProgressEndpoint('c1')) {
      return { data: { activeLast7Days: 3, totalEnrolled: 5 } };
    }
    if (url.includes('/pending/count')) return answers;
    return [];
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HttpGenericService,
          useValue: { get: (url: string) => of(responses(url)) },
        },
      ],
    });
  });

  it('gives the course the content to grade first', async () => {
    // GIVEN
    const service = TestBed.inject(ProfessorOverviewService);

    // WHEN
    const ref = TestBed.runInInjectionContext(() => service.overview(() => [cohort]));
    await settle();

    // THEN
    const [course] = ref.value() ?? [];
    expect(course.pendingChallenges).toBe(2);
    expect(course.answersContentId).toBe('content-7');
  });

  it('leaves the content empty when the answers could not be read', async () => {
    // GIVEN
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HttpGenericService,
          useValue: {
            get: (url: string) => (url.includes('/pending/count') ? of(null) : of(responses(url))),
          },
        },
      ],
    });
    const service = TestBed.inject(ProfessorOverviewService);

    // WHEN
    const ref = TestBed.runInInjectionContext(() => service.overview(() => [cohort]));
    await settle();

    // THEN
    const [course] = ref.value() ?? [];
    expect(course.answersContentId).toBeNull();
    expect(course.pendingChallenges).toBeNull();
  });
});
