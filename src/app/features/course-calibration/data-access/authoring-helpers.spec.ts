import { firstValueFrom, Observable, of, toArray } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pollJob } from './job-polling';
import {
  clearPendingJob,
  PendingAuthoringJob,
  readPendingJob,
  savePendingJob,
} from './pending-job';
import { RubricAssistJob } from './rubric-authoring.models';
import { emptyHistory, recordChange, UNDO_LIMIT, undoChange } from './undo-history';
import { blockedUntilOf, bundleErrorsOf, authoringErrorCode } from './rubric-authoring-api';
import { HttpErrorResponse } from '@angular/common/http';

describe('undo history (memento)', () => {
  it('restores the state before each change, the last one first', () => {
    let history = emptyHistory<number>();
    history = recordChange(history, 1, 'agregar un criterio', null);
    history = recordChange(history, 2, 'quitar «A»', null);
    const first = undoChange(history);
    expect(first?.snapshot).toBe(2);
    const second = undoChange(first!.history);
    expect(second?.snapshot).toBe(1);
    expect(undoChange(second!.history)).toBeNull();
  });

  it('merges consecutive edits of the same field into one step', () => {
    let history = emptyHistory<string>();
    history = recordChange(history, 'a', 'cambiar el nombre', 'name-0');
    history = recordChange(history, 'ab', 'cambiar el nombre', 'name-0');
    history = recordChange(history, 'abc', 'cambiar el peso', 'weight-0');
    expect(history.entries.map(item => item.snapshot)).toEqual(['a', 'abc']);
    // After an undo the same field starts a new step.
    const back = undoChange(history)!.history;
    expect(recordChange(back, 'x', 'cambiar el peso', 'weight-0').entries).toHaveLength(2);
  });

  it('keeps the last fifty steps', () => {
    let history = emptyHistory<number>();
    for (let n = 0; n < UNDO_LIMIT + 5; n++) history = recordChange(history, n, 'x', null);
    expect(history.entries).toHaveLength(UNDO_LIMIT);
    expect(history.entries[0].snapshot).toBe(5);
  });
});

describe('job polling', () => {
  afterEach(() => vi.useRealTimers());

  const job = (status: RubricAssistJob['status']): RubricAssistJob => ({
    id: 'j1',
    status,
    attempts: 0,
  });

  it('asks until the job finishes, 3 s apart during the first minute', async () => {
    vi.useFakeTimers();
    const answers = [job('QUEUED'), job('RUNNING'), job('COMPLETED'), job('COMPLETED')];
    const read = vi.fn(() => of(answers.shift()!));
    const seen = firstValueFrom(pollJob(read).pipe(toArray()));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3_000);
    expect((await seen).map(item => item.status)).toEqual(['QUEUED', 'RUNNING', 'COMPLETED']);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('waits 10 s once the first minute has passed', async () => {
    vi.useFakeTimers();
    let now = 0;
    const read = vi.fn((): Observable<RubricAssistJob> =>
      of(job(now > 60_000 ? 'FAILED' : 'RUNNING')),
    );
    const done = firstValueFrom(pollJob(read, () => now).pipe(toArray()));
    now = 61_000;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(read).toHaveBeenCalledTimes(2);
    expect((await done).at(-1)?.status).toBe('FAILED');
  });
});

describe('pending request in this browser', () => {
  const job: PendingAuthoringJob = {
    kind: 'preflight',
    id: 'p1',
    rubricName: 'TP2',
    caseCount: 3,
    userPrompt: 'Armá una rúbrica',
    criteria: [{ name: 'Claridad', weight: 100, description: 'Explica con sus palabras.' }],
    templateId: '',
    startedAt: 1,
  };

  const memory = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };

  it('keeps one request per course', () => {
    const storage = memory();
    savePendingJob('c1', job, storage);
    expect(readPendingJob('c1', storage)).toEqual(job);
    expect(readPendingJob('c2', storage)).toBeNull();
    clearPendingJob('c1', storage);
    expect(readPendingJob('c1', storage)).toBeNull();
  });

  it('survives storage that throws or holds damaged data', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => savePendingJob('c1', job, broken)).not.toThrow();
    expect(readPendingJob('c1', broken)).toBeNull();
    expect(() => clearPendingJob('c1', broken)).not.toThrow();
    const storage = memory();
    storage.setItem('tpi.calibration.aiRequest.c1', '{"kind":"other"}');
    expect(readPendingJob('c1', storage)).toBeNull();
    expect(readPendingJob('c1', null)).toBeNull();
  });
});

describe('authoring problems', () => {
  const failure = (status: number, body: Record<string, unknown>) =>
    new HttpErrorResponse({ status, error: body });

  it('reads the stable code, the bundle errors and when to try again', () => {
    expect(authoringErrorCode(failure(409, { code: 'AUTHORING_JOB_ACTIVE' }))).toBe(
      'AUTHORING_JOB_ACTIVE',
    );
    expect(authoringErrorCode(failure(409, { code: 'OTHER' }))).toBeNull();
    expect(
      bundleErrorsOf(
        failure(422, {
          errors: [{ path: 'dimensions[0]', code: 'REQUIRED', message: 'x' }, { field: 'name' }],
        }),
      ),
    ).toEqual([{ path: 'dimensions[0]', code: 'REQUIRED', message: 'x' }]);
    expect(bundleErrorsOf(failure(500, {}))).toEqual([]);
    expect(blockedUntilOf(failure(429, { blocked_until: '2026-10-31T12:10:00Z' }), 0)).toBe(
      Date.parse('2026-10-31T12:10:00Z'),
    );
    expect(blockedUntilOf(failure(429, { retry_after: 60 }), 1_000)).toBe(61_000);
    expect(blockedUntilOf(failure(429, {}), 0)).toBeNull();
  });
});
