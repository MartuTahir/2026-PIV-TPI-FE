import { TestBed } from '@angular/core/testing';

import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PendingCorrectionQueue } from './pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
  PendingScope,
} from './pending-corrections.service';

const attempt = (attemptId: string): PendingCorrection => ({
  attemptId,
  challengeId: 'c1',
  challengeTitle: 'Loops',
  contentType: 'PRACTICAL',
  studentId: 's1',
  studentName: 'Ana',
  attemptNumber: 1,
  submittedAt: null,
});

const result = (ids: string[], failedChallenges = 0): PendingCorrectionsResult => ({
  items: ids.map(attempt),
  failedChallenges,
});

describe('PendingCorrectionQueue', () => {
  const load = vi.fn();
  const scope: PendingScope = { cohortId: 'course-1', challenges: [], students: new Map() };
  const ids = (queue: PendingCorrectionQueue): string[] =>
    queue.items().map(item => item.attemptId);

  const queue = (): PendingCorrectionQueue => TestBed.inject(PendingCorrectionQueue);

  beforeEach(() => {
    load.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: PendingCorrectionsService, useValue: { load } }],
    });
  });

  it('starts with the list: every attempt is a member and the course is known', () => {
    queue().start(scope, [attempt('a1'), attempt('a2')]);

    expect(ids(queue())).toEqual(['a1', 'a2']);
    expect(queue().isMember('a1')).toBe(true);
    expect(queue().isMember('other')).toBe(false);
    expect(queue().isMember(null)).toBe(false);
    expect(queue().cohortId()).toBe('course-1');
  });

  it('forgets everything when it is cleared', () => {
    queue().start(scope, [attempt('a1')]);

    queue().clear();

    expect(ids(queue())).toEqual([]);
    expect(queue().isMember('a1')).toBe(false);
    expect(queue().cohortId()).toBeNull();
  });

  it('drops a corrected attempt from the pending list but keeps it as a member', () => {
    queue().start(scope, [attempt('a1'), attempt('a2'), attempt('a3')]);
    load.mockReturnValue(of(result(['a1', 'a3'])));

    queue().refresh();

    expect(ids(queue())).toEqual(['a1', 'a3']);
    expect(queue().isMember('a2')).toBe(true);
  });

  it('adds an attempt that became pending meanwhile to the walk, so its review keeps the bar', () => {
    queue().start(scope, [attempt('a1')]);
    load.mockReturnValue(of(result(['a1', 'new'])));

    queue().refresh();

    expect(ids(queue())).toEqual(['a1', 'new']);
    expect(queue().isMember('new')).toBe(true);
  });

  it('keeps the list when some challenge could not be read, so attempts do not vanish', () => {
    queue().start(scope, [attempt('a1'), attempt('a2')]);
    load.mockReturnValue(of(result(['a1'], 1)));

    queue().refresh();

    expect(ids(queue())).toEqual(['a1', 'a2']);
  });

  it('keeps the list when the read fails', () => {
    queue().start(scope, [attempt('a1')]);
    load.mockReturnValue(throwError(() => new Error('offline')));

    queue().refresh();

    expect(ids(queue())).toEqual(['a1']);
  });

  it('ignores the answer of a read that a newer one replaced', () => {
    queue().start(scope, [attempt('a1'), attempt('a2')]);
    const first = new Subject<PendingCorrectionsResult>();
    load.mockReturnValueOnce(first).mockReturnValueOnce(of(result(['a2'])));

    queue().refresh();
    queue().refresh();
    first.next(result(['a1', 'a2']));

    expect(ids(queue())).toEqual(['a2']);
  });

  it('does not read anything without a walk in progress', () => {
    queue().refresh();

    expect(load).not.toHaveBeenCalled();
  });
});
