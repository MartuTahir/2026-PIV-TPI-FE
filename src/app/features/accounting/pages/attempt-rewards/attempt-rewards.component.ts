import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';

import { GenericCard, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { TPipe } from '../../../../core/i18n';
import { readAttemptItems } from '../../data-access/attempt-items';
import {
  type MotorAttemptRewards,
  SETTLE_RETRY_MS,
  rewardsOf,
} from '../../data-access/attempt-rewards';
import { AttemptLifeComponent } from '../attempt-life/attempt-life.component';

/**
 * What a finished attempt gave the student: the coins and the experience Motor awarded, and
 * whether Accounting took a life for it. Motor's award arrives with the correction, so it is read
 * again on its own, a few times, until it is there; a placeholder holds its place meanwhile. The
 * life is read once the award is there, because Accounting settles right after it.
 *
 * Renders nothing until the attempt is settled.
 */
@Component({
  selector: 'app-attempt-rewards',
  imports: [AttemptLifeComponent, GenericCard, GenericSkeleton, GenericStat, TPipe],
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
            <app-attempt-life [courseId]="course()" [attemptId]="attemptId()" [ready]="true" />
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

  protected readonly course = computed(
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
  }
}
