import { TestBed } from '@angular/core/testing';

import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http';
import {
  PendingCorrection,
  PendingCorrectionsService,
  PendingScope,
  pendingReviewCommands,
} from './pending-corrections.service';

describe('PendingCorrectionsService', () => {
  const get = vi.fn();
  const scope: PendingScope = {
    cohortId: 'course-1',
    challenges: [
      { challengeId: 'c-practical', title: 'Sorting', contentType: 'PRACTICAL' },
      { challengeId: 'c-theory', title: 'Quiz', contentType: 'THEORETICAL' },
    ],
    students: new Map([
      ['s1', 'Ana'],
      ['s2', 'Beto'],
    ]),
  };

  const service = (): PendingCorrectionsService => TestBed.inject(PendingCorrectionsService);

  beforeEach(() => {
    get.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { get } }],
    });
  });

  it('keeps only delivered attempts of the course students, oldest delivery first', () => {
    get.mockImplementation((url: string) =>
      of(
        url.includes('c-practical')
          ? [
              {
                attemptId: 'a2',
                studentId: 's2',
                status: 'PENDING_MANUAL',
                submittedAt: '2026-11-02T10:00:00Z',
              },
              {
                attemptId: 'a3',
                studentId: 's1',
                status: 'COMPLETED',
                submittedAt: '2026-11-01T10:00:00Z',
              },
              {
                attemptId: 'a4',
                studentId: 'gone',
                status: 'PENDING_MANUAL',
                submittedAt: '2026-11-01T09:00:00Z',
              },
            ]
          : [
              {
                attemptId: 'a1',
                studentId: 's1',
                status: 'SUBMITTED',
                submittedAt: '2026-11-01T08:00:00Z',
              },
            ],
      ),
    );

    let result: { items: PendingCorrection[]; failedChallenges: number } | undefined;
    service()
      .load(scope)
      .subscribe(value => (result = value));

    expect(result?.items.map(item => item.attemptId)).toEqual(['a1', 'a2']);
    expect(result?.items[0]).toMatchObject({ studentName: 'Ana', challengeTitle: 'Quiz' });
    expect(result?.failedChallenges).toBe(0);
  });

  it('flags a challenge that could not be read instead of failing the whole list', () => {
    get.mockImplementation((url: string) =>
      url.includes('c-theory')
        ? throwError(() => new Error('boom'))
        : of([{ attemptId: 'a1', studentId: 's1', status: 'PENDING_MANUAL', submittedAt: null }]),
    );

    let result: { items: PendingCorrection[]; failedChallenges: number } | undefined;
    service()
      .load(scope)
      .subscribe(value => (result = value));

    expect(result?.items.map(item => item.attemptId)).toEqual(['a1']);
    expect(result?.failedChallenges).toBe(1);
  });

  it('reads only a few challenges at once and keeps going as each one answers', () => {
    const open: { url: string; reply: Subject<unknown[]>; done: boolean }[] = [];
    get.mockImplementation((url: string) => {
      const reply = new Subject<unknown[]>();
      open.push({ url, reply, done: false });
      return reply;
    });
    const many: PendingScope = {
      ...scope,
      challenges: Array.from({ length: 10 }, (_, i) => ({
        challengeId: `c-${i}`,
        title: `Challenge ${i}`,
        contentType: 'PRACTICAL',
      })),
    };

    let result: { items: PendingCorrection[]; failedChallenges: number } | undefined;
    service()
      .load(many)
      .subscribe(value => (result = value));

    const inFlight = (): number => open.filter(call => !call.done).length;
    const answerOne = (): void => {
      const call = open.find(item => !item.done);
      call?.reply.next([
        { attemptId: `a-${call.url}`, studentId: 's1', status: 'SUBMITTED', submittedAt: null },
      ]);
      call?.reply.complete();
      if (call) call.done = true;
    };

    expect(inFlight()).toBe(4);
    answerOne();
    expect(open.length).toBe(5);
    expect(inFlight()).toBe(4);
    while (open.some(call => !call.done)) answerOne();

    expect(open.length).toBe(10);
    expect(result?.items.length).toBe(10);
    expect(result?.failedChallenges).toBe(0);
  });

  it('sends theory to the teacher attempt page and practice to the review', () => {
    const base = { attemptId: 'a1' } as PendingCorrection;
    expect(pendingReviewCommands({ ...base, contentType: 'THEORETICAL' })).toEqual([
      '/challenges/theoretical/teacher/attempts',
      'a1',
    ]);
    expect(pendingReviewCommands({ ...base, contentType: 'PRACTICAL' })).toEqual([
      '/challenges/practical/attempts',
      'a1',
      'review',
    ]);
  });
});
