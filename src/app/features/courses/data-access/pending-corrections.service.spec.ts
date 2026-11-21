import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../core/http';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
  PendingScope,
  pendingReviewCommands,
} from './pending-corrections.service';

describe('PendingCorrectionsService', () => {
  const getResponse = vi.fn();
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

  const page = (body: object[], total = body.length): HttpResponse<object[]> =>
    new HttpResponse({ body, headers: new HttpHeaders({ 'X-Total-Count': String(total) }) });

  const service = (): PendingCorrectionsService => TestBed.inject(PendingCorrectionsService);

  beforeEach(() => {
    getResponse.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { getResponse } }],
    });
  });

  it('reads the cohort queue once, filtered by pending status on the server', () => {
    getResponse.mockReturnValue(of(page([])));

    service().load(scope).subscribe();

    expect(getResponse).toHaveBeenCalledTimes(1);
    const [url, options] = getResponse.mock.calls[0] as [string, { params: object }];
    expect(url).toBe('/engine-challenge/courses/course-1/attempts');
    expect(options.params).toMatchObject({
      status: 'SUBMITTED,EVALUATING,PENDING_MANUAL',
      page: 0,
    });
  });

  it('keeps only pending attempts of the scope challenges and students, oldest first', () => {
    getResponse.mockReturnValue(
      of(
        page([
          {
            attemptId: 'a2',
            challengeId: 'c-practical',
            studentId: 's2',
            status: 'PENDING_MANUAL',
            submittedAt: '2026-11-02T10:00:00Z',
          },
          {
            attemptId: 'a3',
            challengeId: 'c-practical',
            studentId: 's1',
            status: 'COMPLETED',
            submittedAt: '2026-11-01T10:00:00Z',
          },
          {
            attemptId: 'a4',
            challengeId: 'c-practical',
            studentId: 'gone',
            status: 'PENDING_MANUAL',
            submittedAt: '2026-11-01T09:00:00Z',
          },
          {
            attemptId: 'a5',
            challengeId: 'not-in-scope',
            studentId: 's1',
            status: 'SUBMITTED',
            submittedAt: '2026-11-01T07:00:00Z',
          },
          {
            attemptId: 'a1',
            challengeId: 'c-theory',
            studentId: 's1',
            status: 'SUBMITTED',
            submittedAt: '2026-11-01T08:00:00Z',
          },
        ]),
      ),
    );

    let result: PendingCorrectionsResult | undefined;
    service()
      .load(scope)
      .subscribe(value => (result = value));

    expect(result?.items.map(item => item.attemptId)).toEqual(['a1', 'a2']);
    expect(result?.items[0]).toMatchObject({ studentName: 'Ana', challengeTitle: 'Quiz' });
  });

  it('walks every page announced by X-Total-Count', () => {
    const first = Array.from({ length: 500 }, (_, index) => ({
      attemptId: `a${index}`,
      challengeId: 'c-theory',
      studentId: 's1',
      status: 'SUBMITTED',
    }));
    getResponse
      .mockReturnValueOnce(of(page(first, 501)))
      .mockReturnValueOnce(
        of(
          page(
            [{ attemptId: 'last', challengeId: 'c-theory', studentId: 's2', status: 'SUBMITTED' }],
            501,
          ),
        ),
      );

    let result: PendingCorrectionsResult | undefined;
    service()
      .load(scope)
      .subscribe(value => (result = value));

    expect(getResponse).toHaveBeenCalledTimes(2);
    expect(result?.items).toHaveLength(501);
  });

  it('fails the whole read, so a caller never takes a partial queue for the real one', () => {
    getResponse.mockReturnValue(throwError(() => new Error('boom')));
    const error = vi.fn();

    service().load(scope).subscribe({ error });

    expect(error).toHaveBeenCalled();
  });

  it('asks nothing when the scope has no challenges', () => {
    let result: PendingCorrectionsResult | undefined;
    service()
      .load({ ...scope, challenges: [] })
      .subscribe(value => (result = value));

    expect(getResponse).not.toHaveBeenCalled();
    expect(result?.items).toEqual([]);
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
