import { Injectable, inject, signal } from '@angular/core';
import { type Observable, ReplaySubject } from 'rxjs';

import { CourseAiConsumptionService } from './course-ai-consumption.service';

/** One per-student top-up operation: each recipient keeps its UUID until it is confirmed. */
export interface CourseAiTopUpRun {
  amount: string;
  keys: ReadonlyMap<string, string>;
  completed: ReadonlySet<string>;
}

/**
 * Keeps pending top-ups per cohort for the whole app session, outside the page lifecycle.
 * Leaving the tab neither drops the original keys nor cancels requests that may already have
 * credited a student, so resuming later never credits a confirmed student twice.
 */
@Injectable({ providedIn: 'root' })
export class CourseAiTopUpRunStore {
  private readonly service = inject(CourseAiConsumptionService);
  private readonly runs = signal<ReadonlyMap<string, CourseAiTopUpRun>>(new Map());
  private readonly inFlight = signal<ReadonlySet<string>>(new Set());
  private readonly executions = new Map<string, Observable<CourseAiTopUpRun | null>>();

  /** Pending run of the cohort, or null when none is waiting. */
  runFor(cohortId: string | undefined): CourseAiTopUpRun | null {
    return cohortId ? (this.runs().get(cohortId) ?? null) : null;
  }

  /** True while the cohort has top-up requests in flight. */
  isRunning(cohortId: string | undefined): boolean {
    return cohortId ? this.inFlight().has(cohortId) : false;
  }

  /**
   * Credit the amount to the recipients that are still pending. A new run is created when the
   * cohort has none; an existing run keeps its amount and keys, and recipients no longer in
   * `activeIds` leave it so a roster change cannot block it. Emits the remaining run (null when
   * every recipient is confirmed) even if the caller has unsubscribed.
   */
  execute(
    cohortId: string,
    amount: string,
    activeIds: readonly string[],
    reason: string,
  ): Observable<CourseAiTopUpRun | null> {
    const running = this.executions.get(cohortId);
    if (running) return running;
    const active = new Set(activeIds);
    const previous = this.runFor(cohortId);
    const keys =
      previous?.amount === amount
        ? new Map([...previous.keys].filter(([id]) => active.has(id) || previous.completed.has(id)))
        : new Map(activeIds.map(id => [id, crypto.randomUUID()]));
    const completed = new Set(previous?.amount === amount ? previous.completed : []);
    const commands = [...keys]
      .filter(([id]) => !completed.has(id))
      .map(([studentId, key]) => ({ studentId, key }));
    this.setRun(cohortId, { amount, keys, completed });
    this.setInFlight(cohortId, true);

    const result = new ReplaySubject<CourseAiTopUpRun | null>(1);
    this.executions.set(cohortId, result);
    this.service.topUpAll(cohortId, commands, amount, reason).subscribe({
      next: outcomes => {
        for (const outcome of outcomes) if (outcome.success) completed.add(outcome.studentId);
        const run = completed.size === keys.size ? null : { amount, keys, completed };
        this.setRun(cohortId, run);
        result.next(run);
      },
      error: (error: unknown) => {
        this.finish(cohortId);
        result.error(error);
      },
      complete: () => {
        this.finish(cohortId);
        result.complete();
      },
    });
    return result;
  }

  /** Forget the pending run; already confirmed credits stay applied. */
  discard(cohortId: string): void {
    if (!this.isRunning(cohortId)) this.setRun(cohortId, null);
  }

  private finish(cohortId: string): void {
    this.executions.delete(cohortId);
    this.setInFlight(cohortId, false);
  }

  private setRun(cohortId: string, run: CourseAiTopUpRun | null): void {
    this.runs.update(current => {
      const next = new Map(current);
      if (run) next.set(cohortId, run);
      else next.delete(cohortId);
      return next;
    });
  }

  private setInFlight(cohortId: string, value: boolean): void {
    this.inFlight.update(current => {
      const next = new Set(current);
      if (value) next.add(cohortId);
      else next.delete(cohortId);
      return next;
    });
  }
}
