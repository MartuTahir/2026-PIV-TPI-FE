import { firstValueFrom, Observable, of, toArray } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pollJob } from './job-polling';
import { RubricAssistJob } from './rubric-authoring.models';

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
