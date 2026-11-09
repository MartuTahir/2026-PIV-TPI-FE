import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';

<<<<<<< HEAD
import { GenericItemIcon, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';
=======
import { GenericButton, GenericItemIcon, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';
>>>>>>> origin/develop

import { TPipe } from '../../../../core/i18n';
import { AttemptLifeOutcomeState } from '../../../challenges/data-access/attempt-life-outcome.models';
import { AttemptLifeOutcomeService } from '../../../challenges/data-access/attempt-life-outcome.service';

interface OutcomeQuery {
  readonly attemptId: string;
  readonly ready: boolean;
  readonly expectedRevision: number | null;
  readonly externallyProvided: boolean;
  readonly reloadNonce: number;
}

/**
<<<<<<< HEAD
 * Whether a finished attempt cost the student a life, read from their lives ledger in Accounting:
 * the deduction keeps the attempt as its source. Accounting settles a moment after the correction,
 * so without the deduction the ledger is read again on its own, a few times. A recent attempt
 * with no deduction remains unknown after the retries: the settlement may still be pending.
 * A placeholder holds its place meanwhile. If the ledger cannot be read, the box says so.
=======
 * Whether a finished attempt cost the student a life, read from Motor's authoritative
 * `/attempts/{attemptId}/life-outcome` endpoint (or received via `[lifeOutcome]` from a container
 * that already resolved it before revealing the review).
>>>>>>> origin/develop
 *
 * It never infers confirmation from `approved`, absence in the Accounting ledger, `life_at_stake`,
 * `rewards_suppressed`, `subtract_live`, timeouts, or errors.
 *
 * Reads nothing until `ready` is true.
 */
@Component({
  selector: 'app-attempt-life',
<<<<<<< HEAD
  imports: [GenericItemIcon, GenericSkeleton, GenericStat, TPipe],
=======
  imports: [GenericButton, GenericItemIcon, GenericSkeleton, GenericStat, TPipe],
>>>>>>> origin/develop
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
<<<<<<< HEAD
            {{ outcome === 'lost' ? '-1' : outcome === 'kept' ? '0' : '—' }}
=======
            {{
              outcome === 'lost'
                ? summaryLostValue()
                : outcome === 'kept'
                  ? summaryKeptValue()
                  : '—'
            }}
>>>>>>> origin/develop
          </strong>
          <span class="life-hint">
            {{
              (outcome === 'lost'
<<<<<<< HEAD
                ? 'attemptRewards.lifeLost'
=======
                ? lostHintKey()
>>>>>>> origin/develop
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
<<<<<<< HEAD
            value="−1"
            [hint]="'attemptRewards.lifeLost' | t"
=======
            [value]="statLostValue()"
            [hint]="lostHintKey() | t"
>>>>>>> origin/develop
          />
        }
        @case ('kept') {
          <generic-stat
            layout="inline"
            itemKind="heart"
            tone="success"
            [label]="'attemptRewards.lives' | t"
<<<<<<< HEAD
            value="0"
=======
            [value]="summaryKeptValue()"
>>>>>>> origin/develop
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
<<<<<<< HEAD
        }
        @default {
          @if (ready() && courseId()) {
=======
          @if (lifeOutcome() === null && ready()) {
            <generic-button variant="quiet" size="sm" (click)="retry()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          }
        }
        @default {
          @if (ready()) {
>>>>>>> origin/develop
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
  /** Retained for template compatibility with existing callers. */
  readonly courseId = input<string | null>(null);
  readonly attemptId = input.required<string>();
  /** True once Motor may have settled the attempt result. */
  readonly ready = input(false);
  readonly summary = input(false);
<<<<<<< HEAD
  /** When the attempt started (ISO-8601): the ledger is read from then. */
=======
  /** Retained for template compatibility; never used to infer life confirmation. */
>>>>>>> origin/develop
  readonly startedAt = input<string | null>(null);
  /** Retained for template compatibility; never used to infer life confirmation. */
  readonly completedAt = input<string | null>(null);
  /** Retained for template compatibility; never used to infer life confirmation. */
  readonly approved = input(false);
  /** Expected `result_revision` from Motor's academic result when available. */
  readonly expectedRevision = input<number | null>(null);
  /** Pre-resolved life outcome state from a parent container, avoiding duplicate requests. */
  readonly lifeOutcome = input<AttemptLifeOutcomeState | null>(null);

  private readonly lifeOutcomeService = inject(AttemptLifeOutcomeService);
  private readonly reloadNonce = signal(0);

  private readonly query = computed<OutcomeQuery>(() => ({
    attemptId: this.attemptId().trim(),
    ready: this.ready(),
    expectedRevision: this.expectedRevision(),
    externallyProvided: this.lifeOutcome() !== null,
    reloadNonce: this.reloadNonce(),
  }));

  private readonly outcomeResource = rxResource<AttemptLifeOutcomeState | null, OutcomeQuery>({
    params: () => this.query(),
    stream: ({ params }) => {
      if (!params.ready || params.externallyProvided || !params.attemptId) {
        return of(null);
      }
      return this.lifeOutcomeService.resolve(params.attemptId, {
        expectedRevision: params.expectedRevision,
      });
    },
  });

  protected readonly resolvedOutcome = computed<AttemptLifeOutcomeState | null>(() => {
    if (!this.ready()) return null;
    const external = this.lifeOutcome();
    if (external !== null) return external;
    return this.outcomeResource.hasValue() ? (this.outcomeResource.value() ?? null) : null;
  });

  protected readonly lostHintKey = computed(() => {
    const outcome = this.resolvedOutcome();
    return outcome?.kind === 'confirmed' && outcome.lifeDelta === null
      ? 'attemptRewards.lifeLostUnknownAmount'
      : 'attemptRewards.lifeLost';
  });

  protected readonly summaryLostValue = computed(() => {
    const outcome = this.resolvedOutcome();
    if (outcome?.kind === 'confirmed' && outcome.lifeDelta === null) return '—';
    const magnitude =
      outcome?.kind === 'confirmed' && outcome.outcome === 'loss' && outcome.lifeDelta !== null
        ? Math.abs(outcome.lifeDelta)
        : 1;
    return `-${magnitude}`;
  });

  protected readonly statLostValue = computed(() => {
    const outcome = this.resolvedOutcome();
    if (outcome?.kind === 'confirmed' && outcome.lifeDelta === null) return '—';
    const magnitude =
      outcome?.kind === 'confirmed' && outcome.outcome === 'loss' && outcome.lifeDelta !== null
        ? Math.abs(outcome.lifeDelta)
        : 1;
    return `−${magnitude}`;
  });

  protected readonly summaryKeptValue = computed(() => {
    const outcome = this.resolvedOutcome();
    if (outcome?.kind === 'confirmed' && outcome.lifeDelta === null) return '—';
    if (
      outcome?.kind === 'confirmed' &&
      outcome.outcome === 'no-loss' &&
      outcome.lifeDelta !== null &&
      outcome.lifeDelta > 0
    ) {
      return `+${outcome.lifeDelta}`;
    }
    return '0';
  });

  /**
<<<<<<< HEAD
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
=======
   * `lost` on explicit `CONFIRMED_LOSS` (`life_delta < 0`), `kept` on explicit `CONFIRMED_NO_LOSS`
   * (`life_delta >= 0`), `null` while waiting (`PENDING` or in-flight), and `unknown` on timeout,
   * transport error, 404/unavailable, stale revision, or rejected payload.
   */
  protected readonly life = computed((): 'lost' | 'kept' | 'unknown' | null => {
    if (!this.ready()) return null;
    const external = this.lifeOutcome();
    if (external === null) {
      if (this.outcomeResource.isLoading()) return null;
      if (this.outcomeResource.error()) return 'unknown';
    }
    const outcome = this.resolvedOutcome();
    if (!outcome || outcome.kind === 'pending') return null;
    if (outcome.kind === 'confirmed') {
      if (outcome.outcome === 'unknown') return 'unknown';
      return outcome.outcome === 'loss' ? 'lost' : 'kept';
    }
    return 'unknown';
>>>>>>> origin/develop
  });

  retry(): void {
    this.reloadNonce.update(value => value + 1);
  }
}
