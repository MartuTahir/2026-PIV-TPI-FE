import { type Observable, exhaustMap, last, retry, take, takeWhile, timer } from 'rxjs';

/** Defaults of the asynchronous job polling. */
const DEFAULT_INTERVAL_MS = 1000;
const DEFAULT_MAX_POLLS = 120;
const DEFAULT_RETRY_COUNT = 2;
const DEFAULT_RETRY_DELAY_MS = 1000;

/** Options of {@link pollUntil}. */
export interface PollOptions {
  /** Time between polls. */
  readonly intervalMs?: number;
  /** Maximum number of polls before completing with the last value (which may still be pending). */
  readonly maxPolls?: number;
  /** Retries of one failed poll (a 503 or a network cut, for instance). */
  readonly retryCount?: number;
  /** Delay between retries of a failed poll. */
  readonly retryDelayMs?: number;
}

/**
 * Polls a resource until it leaves the pending state.
 *
 * - `exhaustMap` ignores a tick while the previous request is still in flight, so a slow backend is
 *   not cancelled by the next tick.
 * - Each request retries a couple of times: a transient failure of one poll must not abort a job
 *   that is still running on the server.
 * - It completes with the first non-pending value, or with the last polled value when `maxPolls` is
 *   reached: the caller decides whether that pending value is a timeout.
 *
 * @param fetch one poll
 * @param isPending whether the value is still pending
 * @param options polling options
 * @returns the terminal value, or the last pending one on timeout
 */
export function pollUntil<T>(
  fetch: () => Observable<T>,
  isPending: (value: T) => boolean,
  options: PollOptions = {},
): Observable<T> {
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const maxPolls = options.maxPolls ?? DEFAULT_MAX_POLLS;
  return timer(intervalMs, intervalMs).pipe(
    exhaustMap(() =>
      fetch().pipe(
        retry({
          count: options.retryCount ?? DEFAULT_RETRY_COUNT,
          delay: options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS,
        }),
      ),
    ),
    takeWhile(isPending, true),
    take(maxPolls),
    last(),
  );
}
