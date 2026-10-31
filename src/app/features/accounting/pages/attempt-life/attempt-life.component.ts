import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';

import { GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import { SETTLE_RETRY_MS, lostALife } from '../../data-access/attempt-rewards';

/** Lives movements read to find the deduction of the attempt: the last day covers any attempt. */
const LIVES_WINDOW_MS = 24 * 60 * 60 * 1000;
const LIVES_PAGE_SIZE = 100;

/**
 * Whether a finished attempt cost the student a life, read from their lives ledger in Accounting:
 * the deduction keeps the attempt as its source. Accounting settles a moment after the correction,
 * so without the deduction the ledger is read again on its own, a few times; once the retries run
 * out the attempt cost no life (a non-final attempt, a shield, or an approval). A placeholder
 * holds its place meanwhile. If the ledger cannot be read, the box says so instead of loading.
 *
 * Reads nothing until `ready` and the course are there.
 */
@Component({
  selector: 'app-attempt-life',
  imports: [GenericSkeleton, GenericStat, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (life()) {
      @case ('lost') {
        <generic-stat
          layout="inline"
          itemKind="heart"
          tone="danger"
          [label]="'attemptRewards.lives' | t"
          value="−1"
          [hint]="'attemptRewards.lifeLost' | t"
        />
      }
      @case ('kept') {
        <generic-stat
          layout="inline"
          itemKind="heart"
          tone="success"
          [label]="'attemptRewards.lives' | t"
          value="0"
          [hint]="'attemptRewards.lifeKept' | t"
        />
      }
      @case ('unknown') {
        <generic-stat
          layout="inline"
          itemKind="heart"
          tone="neutral"
          [label]="'attemptRewards.lives' | t"
          value="—"
          [hint]="'attemptRewards.lifeUnknown' | t"
        />
      }
      @default {
        @if (ready() && courseId()) {
          <div role="status" [attr.aria-label]="'attemptRewards.lifeLoading' | t">
            <generic-skeleton class="placeholder" variant="text" [lines]="2" />
          </div>
        }
      }
    }
  `,
  styleUrl: './attempt-life.component.css',
})
export class AttemptLifeComponent {
  /** Cohort id of the course; without it nothing is read. */
  readonly courseId = input<string | null>(null);
  readonly attemptId = input.required<string>();
  /** True once Accounting may have settled the attempt: its result is there. */
  readonly ready = input(false);

  private readonly accounting = inject(AccountingApiService);
  private readonly since = new Date(Date.now() - LIVES_WINDOW_MS).toISOString();

  private readonly lives = this.accounting.myLivesMovementsResource(() => {
    const courseId = this.courseId();
    return this.ready() && courseId
      ? { courseId, size: LIVES_PAGE_SIZE, from: this.since }
      : undefined;
  });
  /** Times the ledger was read again looking for the deduction; a new attempt starts over. */
  private readonly retries = linkedSignal({ source: this.attemptId, computation: () => 0 });

  /**
   * `lost` once the deduction shows up, `kept` when the retries ran out without it, `unknown` when
   * the ledger could not be read.
   */
  protected readonly life = computed((): 'lost' | 'kept' | 'unknown' | null => {
    if (!this.ready() || this.lives.isLoading()) return null;
    if (this.lives.error()) return 'unknown';
    if (!this.lives.hasValue()) return null;
    if (lostALife(this.lives.value()?.content, this.attemptId())) return 'lost';
    return this.retries() >= SETTLE_RETRY_MS.length ? 'kept' : null;
  });

  constructor() {
    // No deduction yet: Accounting may still be settling. Read again until the retries run out.
    effect(onCleanup => {
      if (!this.lives.hasValue() || this.lives.isLoading()) return;
      if (lostALife(this.lives.value()?.content, this.attemptId())) return;
      const wait = SETTLE_RETRY_MS[this.retries()];
      if (wait === undefined) return;
      const timer = setTimeout(() => {
        this.retries.update(retries => retries + 1);
        this.lives.reload();
      }, wait);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
