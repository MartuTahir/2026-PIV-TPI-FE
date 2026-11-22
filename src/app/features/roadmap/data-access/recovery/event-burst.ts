/**
 * Closing one challenge streams a progress event per student, so a screen that re-reads on each
 * event would ask the same list again and again. Reads wait for the burst to end.
 */
export const EVENT_BURST_MS = 2000;

/** A trailing debounce that can be dropped when the screen goes away. */
export interface BurstDebounce {
  (): void;
  /** Drops the pending run, if any. Call it from the teardown of the subscription. */
  cancel(): void;
}

/** Runs `action` once, `ms` after the last call. */
export function debounceBurst(action: () => void, ms: number = EVENT_BURST_MS): BurstDebounce {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const debounced = (() => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      action();
    }, ms);
  }) as BurstDebounce;
  debounced.cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return debounced;
}
