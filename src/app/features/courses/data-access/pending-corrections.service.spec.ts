import { TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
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
