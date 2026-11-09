import { Injectable, Signal, computed, inject, signal } from '@angular/core';

import { Subscription } from 'rxjs';

import {
  PendingCorrection,
  PendingCorrectionsService,
  PendingScope,
} from './pending-corrections.service';

/**
 * The attempts a professor chose to correct one after another. The Entregas page starts it, and
 * each review screen shows where the attempt stands in it with the arrows to move between them.
 * It lives in memory only: a page reload ends the walk and the review screens simply show no bar.
 */
@Injectable({ providedIn: 'root' })
export class PendingCorrectionQueue {
  private readonly service = inject(PendingCorrectionsService);
  private readonly scope = signal<PendingScope | null>(null);
  /** What is still pending; shrinks when a refresh finds an attempt already corrected. */
  private readonly pending = signal<readonly PendingCorrection[]>([]);
  /**
   * Every attempt of the walk, so a corrected one still shows the bar. A pending attempt that shows up
   * while walking (a student delivers meanwhile) joins it, instead of opening without the bar.
   */
  private readonly members = signal<ReadonlySet<string>>(new Set());
  private refreshing: Subscription | null = null;

  readonly items: Signal<readonly PendingCorrection[]> = this.pending.asReadonly();
  readonly cohortId = computed(() => this.scope()?.cohortId ?? null);

  /** Whether the attempt belongs to the walk in progress. */
  isMember(attemptId: string | null | undefined): boolean {
    return !!attemptId && this.members().has(attemptId);
  }

  start(scope: PendingScope, items: readonly PendingCorrection[]): void {
    this.refreshing?.unsubscribe();
    this.scope.set(scope);
    this.pending.set(items);
    this.members.set(new Set(items.map(item => item.attemptId)));
  }

  clear(): void {
    this.refreshing?.unsubscribe();
    this.scope.set(null);
    this.pending.set([]);
    this.members.set(new Set());
  }

  /** Reads what is pending again, silently: a failed read keeps the list that was on screen. */
  refresh(): void {
    const scope = this.scope();
    if (!scope) return;
    this.refreshing?.unsubscribe();
    this.refreshing = this.service.load(scope).subscribe({
      next: result => {
        // A partial read must not make attempts vanish just because their challenge failed.
        if (result.failedChallenges > 0) return;
        this.pending.set(result.items);
        this.members.update(
          current => new Set([...current, ...result.items.map(item => item.attemptId)]),
        );
      },
      error: () => undefined, // error-toast-exempt: the bar keeps its last known list
    });
  }
}
