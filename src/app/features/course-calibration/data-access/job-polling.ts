import { defer, EMPTY, expand, Observable, switchMap, takeWhile, timer } from 'rxjs';

import { nextPollDelay } from './calibration.models';
import { AssistJobStatus, RubricAssistJob } from './rubric-authoring.models';

/** @returns whether a job will not change any more */
export const isFinishedJob = (status: AssistJobStatus): boolean =>
  status === 'COMPLETED' || status === 'FAILED';

/**
 * Follows a job until it finishes: asks right away, then every 3 s during the first minute and
 * every 10 s after that. Emits every answer, the finished one last, and completes.
 *
 * @param read asks the server for the job once
 * @param clock the current time in milliseconds (replaceable in specs)
 */
export function pollJob<R>(
  read: () => Observable<RubricAssistJob<R>>,
  clock: () => number = Date.now,
): Observable<RubricAssistJob<R>> {
  const started = clock();
  return defer(read).pipe(
    expand(job =>
      isFinishedJob(job.status)
        ? EMPTY
        : timer(nextPollDelay(clock() - started)).pipe(switchMap(read)),
    ),
    takeWhile(job => !isFinishedJob(job.status), true),
  );
}
