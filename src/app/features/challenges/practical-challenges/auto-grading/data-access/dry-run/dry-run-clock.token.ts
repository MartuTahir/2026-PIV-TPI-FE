import { InjectionToken } from '@angular/core';
import { Observable, timer } from 'rxjs';

/**
 * Clock abstraction for time and intervals in dry-run executions.
 * Allows deterministic tests without requiring real timers or TestBed.
 */
export interface DryRunClock {
  /**
   * Returns current epoch milliseconds.
   */
  readonly now: () => number;
  /**
   * Creates an Observable that produces a value after dueTime and periodically thereafter.
   * @param dueTime initial delay in milliseconds
   * @param period interval period in milliseconds
   */
  readonly timer: (dueTime: number | Date, period?: number) => Observable<number>;
}

/**
 * Default clock implementation backed by JavaScript standard timers and Date.
 */
export const DEFAULT_DRY_RUN_CLOCK: DryRunClock = {
  now: (): number => Date.now(),
  timer: (dueTime, period): Observable<number> =>
    period !== undefined ? timer(dueTime, period) : timer(dueTime),
};

/**
 * Injection token for the dry-run countdown clock.
 */
export const DRY_RUN_CLOCK = new InjectionToken<DryRunClock>('DRY_RUN_CLOCK', {
  providedIn: 'root',
  factory: (): DryRunClock => DEFAULT_DRY_RUN_CLOCK,
});
