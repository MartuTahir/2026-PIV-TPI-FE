import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { GenericCard, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { TPipe } from '../../../../core/i18n';
import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import { readAttemptItems } from '../../data-access/attempt-items';
import {
  type MotorAttemptRewards,
  SETTLE_RETRY_MS,
  lostALife,
  rewardsOf,
} from '../../data-access/attempt-rewards';

/** Lives movements read to find the deduction of the attempt: the last day covers any attempt. */
const LIVES_WINDOW_MS = 24 * 60 * 60 * 1000;
const LIVES_PAGE_SIZE = 100;

/**
 * What a finished attempt gave the student: the coins and the experience Motor awarded, and
 * whether Accounting took a life for it. Motor's award arrives with the correction and Accounting
 * settles a moment later, so each one is read again on its own, a few times, until it is there;
 * placeholders hold its place meanwhile. Without a life deduction once the retries run out, the
 * attempt cost no life (a non-final attempt, a shield, or an approval).
 *
 * Renders nothing until the attempt is settled.
 */
@Component({
  selector: 'app-attempt-rewards',
  imports: [GenericCard, GenericSkeleton, GenericStat, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (settled() && challenge()) {
      <generic-card padding="md" data-testid="attempt-rewards">
        <h3 class="title">{{ 'attemptRewards.title' | t }}</h3>
        @if (rewards(); as earned) {
          <div class="stats">
            <generic-stat
              layout="inline"
              itemKind="coin"
              tone="gold"
              [label]="'attemptRewards.coins' | t"
              [value]="'+' + earned.coins"
            />
            <generic-stat
              layout="inline"
              itemKind="xp"
              tone="primary"
              [label]="'attemptRewards.experience' | t"
              [value]="'+' + earned.experience"
            />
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
              @default {
                <generic-skeleton class="placeholder" variant="text" [lines]="1" />
              }
            }
          </div>
        } @else {
          <div role="status" [attr.aria-label]="'attemptRewards.loading' | t">
            <generic-skeleton variant="text" [lines]="2" />
          </div>
        }
      </generic-card>
    }
  `,
  styleUrl: './attempt-rewards.component.css',
})
export class AttemptRewardsComponent {
  /** Cohort id of the course; the entry kept by the roadmap names it when the page does not. */
  readonly courseId = input<string | null>(null);
  readonly challengeId = input<string | null>(null);
  readonly attemptId = input.required<string>();
  /** True once the attempt has its result: only then there is something to show. */
  readonly settled = input(false);

  private readonly http = inject(HttpGenericService);
  private readonly accounting = inject(AccountingApiService);
  private readonly since = new Date(Date.now() - LIVES_WINDOW_MS).toISOString();

  private readonly course = computed(
    () => this.courseId() ?? readAttemptItems(this.attemptId())?.courseId ?? null,
  );
  protected readonly challenge = computed(
    () => this.challengeId() ?? readAttemptItems(this.attemptId())?.challengeId ?? null,
  );

  private readonly result = this.http.resource<MotorAttemptRewards>(() => {
    const challengeId = this.challenge();
    if (!this.settled() || !challengeId) return undefined;
    return `/engine-challenge/challenges/${encodeURIComponent(challengeId)}/intentos/${encodeURIComponent(this.attemptId())}`;
  });
  protected readonly rewards = computed(() =>
    this.result.hasValue() ? rewardsOf(this.result.value()) : null,
  );

  /** The lives ledger, read once Motor has its award: Accounting settles right after it. */
  private readonly lives = this.accounting.myLivesMovementsResource(() => {
    const courseId = this.course();
    return this.rewards() && courseId
      ? { courseId, size: LIVES_PAGE_SIZE, from: this.since }
      : undefined;
  });
  /** Times the lives ledger was read again looking for the deduction. */
  private readonly livesRetries = signal(0);

  /** `lost` once the deduction shows up, `kept` when the retries ran out without it. */
  protected readonly life = computed((): 'lost' | 'kept' | null => {
    if (!this.lives.hasValue() || this.lives.isLoading()) return null;
    if (lostALife(this.lives.value()?.content, this.attemptId())) return 'lost';
    return this.livesRetries() >= SETTLE_RETRY_MS.length ? 'kept' : null;
  });

  constructor() {
    // Motor answered before its correction ended: ask again after a growing wait.
    let resultReads = 0;
    effect(onCleanup => {
      if (!this.settled() || this.rewards() || !this.result.hasValue() || this.result.isLoading()) {
        return;
      }
      const wait = SETTLE_RETRY_MS[resultReads];
      if (wait === undefined) return;
      const timer = setTimeout(() => {
        resultReads++;
        this.result.reload();
      }, wait);
      onCleanup(() => clearTimeout(timer));
    });
    // No deduction yet: Accounting may still be settling. Read again until the retries run out.
    effect(onCleanup => {
      if (!this.lives.hasValue() || this.lives.isLoading()) return;
      if (lostALife(this.lives.value()?.content, this.attemptId())) return;
      const wait = SETTLE_RETRY_MS[this.livesRetries()];
      if (wait === undefined) return;
      const timer = setTimeout(() => {
        this.livesRetries.update(retries => retries + 1);
        this.lives.reload();
      }, wait);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
