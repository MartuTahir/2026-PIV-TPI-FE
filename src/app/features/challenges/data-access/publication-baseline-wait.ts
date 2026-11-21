import { Observable, catchError, defer, finalize, of, switchMap, throwError, timer } from 'rxjs';

import { PublicationFreezeRejectedError } from './publication-freeze-rejected.error';

/** Diagnostic of a freeze refused only because the baseline of the content is still running. */
export const BASELINE_NOT_READY = 'BASELINE_NOT_READY';

/** State of the last baseline run of a bug-fixing or refactoring challenge, as the practical service reports it. */
export type PublicationBaselineStatus = 'PENDING' | 'READY' | 'INVALID' | 'FAILED';

/** The baseline ended in a state that waiting cannot fix: the content must change before it can be published. */
export class PublicationBaselineUnusableError extends Error {
  constructor(readonly baselineStatus: 'INVALID' | 'FAILED') {
    super(`The baseline of the content ended ${baselineStatus}`);
    this.name = 'PublicationBaselineUnusableError';
  }
}

/** How long and how often the publication waits for the baseline. */
export interface BaselineWaitOptions {
  /** Pause between two freeze attempts, in milliseconds. */
  readonly pollMs: number;
  /** Time after which the last refusal is told, in milliseconds. */
  readonly timeoutMs: number;
  /** Clock, replaceable in tests. */
  readonly now?: () => number;
}

/**
 * Whether a freeze refusal only asks to wait: every diagnostic is `BASELINE_NOT_READY`. A refusal that also
 * names something the teacher must fix is told at once, since waiting would not change it.
 * @param error what the freeze request failed with
 * @returns true when waiting for the baseline can make the freeze succeed
 */
export function waitsForBaseline(error: unknown): boolean {
  return (
    error instanceof PublicationFreezeRejectedError &&
    error.diagnostics.length > 0 &&
    error.diagnostics.every(code => code === BASELINE_NOT_READY)
  );
}

/**
 * Freezes a publication, waiting for the baseline of a bug-fixing or refactoring challenge when the practical
 * service refuses because that run is still going (#2951). Saving the content starts the run and it takes a few
 * seconds, so a publication asked right after the save would otherwise always fail once.
 *
 * Each attempt is a new freeze request (the engine replays the stored answer of a repeated operation id). While
 * the refusal only asks to wait, the baseline is read: a run that ended `INVALID` or `FAILED` stops the wait with
 * {@link PublicationBaselineUnusableError}; otherwise the freeze is asked again after `pollMs`, until `timeoutMs`,
 * when the last refusal is told. A baseline that cannot be read never stops the wait on its own.
 * @param freeze one freeze request
 * @param readBaseline the state of the last baseline run, or null when it cannot be told
 * @param options pause, limit and clock
 * @param onWaiting told true when the wait starts and false when it ends, however it ends
 * @returns completes when the publication is frozen; fails with the reason otherwise
 */
export function freezeWhenBaselineReady(
  freeze: () => Observable<void>,
  readBaseline: () => Observable<PublicationBaselineStatus | null>,
  options: BaselineWaitOptions,
  onWaiting: (waiting: boolean) => void = () => undefined,
): Observable<void> {
  const now = options.now ?? Date.now;
  return defer(() => {
    const deadline = now() + options.timeoutMs;
    let waiting = false;
    const attempt = (): Observable<void> =>
      defer(freeze).pipe(
        catchError((error: unknown) => {
          if (!waitsForBaseline(error) || now() >= deadline) return throwError(() => error);
          if (!waiting) {
            waiting = true;
            onWaiting(true);
          }
          return readBaseline().pipe(
            catchError(() => of(null)),
            switchMap(status =>
              status === 'INVALID' || status === 'FAILED'
                ? throwError(() => new PublicationBaselineUnusableError(status))
                : timer(options.pollMs).pipe(switchMap(attempt)),
            ),
          );
        }),
      );
    return attempt().pipe(
      finalize(() => {
        if (waiting) onWaiting(false);
      }),
    );
  });
}
