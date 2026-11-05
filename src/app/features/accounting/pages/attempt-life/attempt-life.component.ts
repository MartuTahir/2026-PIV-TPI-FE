import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';

import { GenericItemIcon, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import { SETTLE_RETRY_MS, lostALife } from '../../data-access/attempt-rewards';

/** Without the start of the attempt, the lives read go back this far: the last day. */
const LIVES_WINDOW_MS = 24 * 60 * 60 * 1000;
const LIVES_PAGE_SIZE = 100;
/** Accounting settles within seconds of the result: past this, a missing deduction is not late. */
const SETTLE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Whether a finished attempt cost the student a life, read from their lives ledger in Accounting:
 * the deduction keeps the attempt as its source. Accounting settles a moment after the correction,
 * so without the deduction the ledger is read again on its own, a few times. A recent attempt
 * with no deduction remains unknown after the retries: the settlement may still be pending.
 * A placeholder holds its place meanwhile. If the ledger cannot be read, the box says so.
 *
 * The ledger is read from the start of the attempt, so an old attempt is found too; an approved
 * attempt costs no life, so it is told at once. Only a result finished a moment ago is read again:
 * an older one has long been settled. Without the start, only the last day is read, so a deduction
 * that is not there may be older: the box then says it cannot tell. Corrections of the professor (a reversal, or the
 * adjustment of a changed grade) count with the deduction they correct.
 *
 * Reads nothing until `ready` and the course are there.
 */
@Component({
  selector: 'app-attempt-life',
  imports: [GenericItemIcon, GenericSkeleton, GenericStat, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (summary() && life(); as outcome) {
      <div class="life-summary">
        <span class="life-icon" aria-hidden="true">
          <generic-item-icon kind="heart" [size]="26" />
        </span>
        <div>
          <span class="life-label">{{ 'attemptRewards.lives' | t }}</span>
          <strong class="life-value">
            {{ outcome === 'lost' ? '-1' : outcome === 'kept' ? '0' : '—' }}
          </strong>
          <span class="life-hint">
            {{
              (outcome === 'lost'
                ? 'attemptRewards.lifeLost'
                : outcome === 'kept'
                  ? 'attemptRewards.lifeKept'
                  : 'attemptRewards.lifeUnknown'
              ) | t
            }}
          </span>
        </div>
      </div>
    } @else {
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
  readonly summary = input(false);
  /** When the attempt started (ISO-8601): the ledger is read from then. */
  readonly startedAt = input<string | null>(null);
  /** When the attempt was finished (ISO-8601): only a recent one may still be settling. */
  readonly completedAt = input<string | null>(null);
  /** True when the attempt was approved: an approval never costs a life. */
  readonly approved = input(false);

  private readonly accounting = inject(AccountingApiService);
  private readonly lastDay = new Date(Date.now() - LIVES_WINDOW_MS).toISOString();
  /** Where the ledger is read from: the start of the attempt, or the last day without it. */
  private readonly since = computed(() => {
    const started = Date.parse(this.startedAt() ?? '');
    return Number.isNaN(started) ? this.lastDay : new Date(started).toISOString();
  });

  private readonly lives = this.accounting.myLivesMovementsResource(() => {
    const courseId = this.courseId();
    return this.ready() && !this.approved() && courseId
      ? { courseId, size: LIVES_PAGE_SIZE, from: this.since() }
      : undefined;
  });
  /** Whether the start of the attempt is known, so the read covers the whole attempt. */
  private readonly fromStart = computed(() => !Number.isNaN(Date.parse(this.startedAt() ?? '')));
  /** Whether Accounting may still be settling: the attempt was finished a moment ago (or unknown). */
  private readonly settling = computed(() => {
    const finished = Date.parse(this.completedAt() ?? '');
    return Number.isNaN(finished) || Date.now() - finished < SETTLE_WINDOW_MS;
  });
  /** Times the ledger was read again looking for the deduction; a new attempt starts over. */
  private readonly retries = linkedSignal({ source: this.attemptId, computation: () => 0 });

  /**
   * `lost` once the deduction shows up, `kept` for an old complete ledger, `unknown` when
   * the ledger could not be read, or was read cut and the deduction may be in the rest.
   */
  protected readonly life = computed((): 'lost' | 'kept' | 'unknown' | null => {
    if (!this.ready()) return null;
    if (this.approved()) return 'kept';
    if (this.lives.isLoading()) return null;
    if (this.lives.error()) return 'unknown';
    if (!this.lives.hasValue()) return null;
    const page = this.lives.value();
    if (lostALife(page?.content, this.attemptId())) return 'lost';
    if (this.settling()) {
      return this.retries() < SETTLE_RETRY_MS.length ? null : 'unknown';
    }
    if (!this.fromStart()) return 'unknown';
    return page && page.content.length < page.totalElements ? 'unknown' : 'kept';
  });

  constructor() {
    // No deduction yet: Accounting may still be settling. Read again until the retries run out.
    effect(onCleanup => {
      if (!this.lives.hasValue() || this.lives.isLoading()) return;
      if (lostALife(this.lives.value()?.content, this.attemptId())) return;
      if (!this.settling()) return;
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
