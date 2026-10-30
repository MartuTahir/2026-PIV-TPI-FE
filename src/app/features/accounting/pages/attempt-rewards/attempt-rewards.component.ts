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
import { readAttemptItems } from '../../data-access/attempt-items';
import {
  type MotorAttemptRewards,
  SETTLE_RETRY_MS,
  rewardsOf,
} from '../../data-access/attempt-rewards';
import { AttemptLifeComponent } from '../attempt-life/attempt-life.component';

/**
 * What a finished attempt gave the student: the coins and the experience Motor awarded, and
 * whether Accounting took a life for it. The three boxes are drawn at once as placeholders and
 * each one fills in when its source answers; the life is read at the same time as Motor's award.
 * Motor's award arrives with the correction, so it is read again on its own, a few times, until
 * it is there.
 *
 * An attempt waiting for the professor's correction has nothing to give yet: the card says so
 * and reads nothing. The same text replaces the placeholders if Motor still has no award once the
 * retries run out. If Motor cannot be read, the coins and the experience say so instead of loading.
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
        @if (awaiting()) {
          <p class="pending">{{ 'attemptRewards.pending' | t }}</p>
        } @else {
          <div class="stats">
            @if (rewards(); as earned) {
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
            } @else if (failed()) {
              <generic-stat
                layout="inline"
                itemKind="coin"
                tone="neutral"
                [label]="'attemptRewards.coins' | t"
                value="—"
              />
              <generic-stat
                layout="inline"
                itemKind="xp"
                tone="neutral"
                [label]="'attemptRewards.experience' | t"
                value="—"
                [hint]="'attemptRewards.rewardsUnknown' | t"
              />
            } @else {
              <div
                class="placeholders"
                role="status"
                [attr.aria-label]="'attemptRewards.loading' | t"
              >
                <generic-skeleton class="placeholder" variant="card" />
                <generic-skeleton class="placeholder" variant="card" />
              </div>
            }
            <app-attempt-life [courseId]="course()" [attemptId]="attemptId()" [ready]="true" />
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
  /** True while the attempt waits for the professor's correction: there is no award yet. */
  readonly pending = input(false);

  private readonly http = inject(HttpGenericService);

  protected readonly course = computed(
    () => this.courseId() ?? readAttemptItems(this.attemptId())?.courseId ?? null,
  );
  protected readonly challenge = computed(
    () => this.challengeId() ?? readAttemptItems(this.attemptId())?.challengeId ?? null,
  );

  private readonly result = this.http.resource<MotorAttemptRewards>(() => {
    const challengeId = this.challenge();
    if (!this.settled() || this.pending() || !challengeId) return undefined;
    return `/engine-challenge/challenges/${encodeURIComponent(challengeId)}/intentos/${encodeURIComponent(this.attemptId())}`;
  });
  protected readonly rewards = computed(() =>
    this.result.hasValue() ? rewardsOf(this.result.value()) : null,
  );
  /** Times Motor was read again waiting for its award. */
  private readonly resultReads = signal(0);
  /** No award to show: the correction is pending, or Motor still had none after the retries. */
  protected readonly awaiting = computed(
    () =>
      this.pending() ||
      (!this.rewards() &&
        this.result.hasValue() &&
        !this.result.isLoading() &&
        this.resultReads() >= SETTLE_RETRY_MS.length),
  );

  /** Motor could not be read: the boxes say so instead of loading. */
  protected readonly failed = computed(() => !!this.result.error() && !this.result.isLoading());

  constructor() {
    // Motor answered before its correction ended: ask again after a growing wait.
    effect(onCleanup => {
      if (!this.settled() || this.rewards() || !this.result.hasValue() || this.result.isLoading()) {
        return;
      }
      const wait = SETTLE_RETRY_MS[this.resultReads()];
      if (wait === undefined) return;
      const timer = setTimeout(() => {
        this.resultReads.update(reads => reads + 1);
        this.result.reload();
      }, wait);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
