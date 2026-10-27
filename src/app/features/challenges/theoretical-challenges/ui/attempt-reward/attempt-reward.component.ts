import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericIcon } from '@2026-p4-fe/ui';

import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { TPipe } from '../../../../../core/i18n';

/**
 * What the delivery changed in the student's account: the coins and lives that came in or went
 * out, shown with a short animation, or the reason there is nothing to animate (correction
 * pending, no change, or a delay). Presentational: the page runs the settlement and passes its
 * step. The text is announced politely, and the motion stops under reduced motion.
 */
@Component({
  selector: 'app-attempt-reward',
  imports: [GenericIcon, TPipe],
  template: `
    @if (step(); as current) {
      <section
        class="reward"
        [class.inline]="inline()"
        [attr.aria-label]="'attemptResult.reward.title' | t"
        [attr.aria-busy]="busy()"
        aria-live="polite"
      >
        @switch (current.kind) {
          @case ('correcting') {
            <p class="status">{{ 'attemptResult.reward.correcting' | t }}</p>
          }
          @case ('settling') {
            <p class="status">{{ 'attemptResult.reward.settling' | t }}</p>
          }
          @case ('nothing') {
            <p class="status">{{ 'attemptResult.reward.nothing' | t }}</p>
          }
          @case ('pending-manual') {
            <p class="status">{{ 'attemptResult.reward.pendingManual' | t }}</p>
          }
          @case ('timeout') {
            <p class="status">{{ 'attemptResult.reward.timeout' | t }}</p>
          }
        }
        @if (current.kind === 'settled') {
          @if (inline()) {
            <span class="heading">{{ 'attemptResult.reward.heading' | t }}:</span>
          }
          <ul class="chips">
            @if (current.coins !== 0) {
              <li class="chip chip-coins" [class.is-debit]="current.coins < 0">
                <generic-icon name="coin" [size]="20" />
                <span class="chip-label">{{ 'attemptResult.reward.coinsLabel' | t }}</span>
                <strong>{{ signed(current.coins) }}</strong>
              </li>
            }
            @if (current.lives !== 0) {
              <li class="chip chip-lives" [class.is-debit]="current.lives < 0">
                <generic-icon name="heart" [size]="20" />
                <span class="chip-label">{{ 'attemptResult.reward.livesLabel' | t }}</span>
                <strong>{{ signed(current.lives) }}</strong>
              </li>
            }
            @if (current.xp) {
              <li class="chip chip-xp">
                <span class="chip-label">{{ 'attemptResult.reward.xpLabel' | t }}</span>
                <strong>{{ signed(current.xp) }}</strong>
              </li>
            }
          </ul>
          @if (current.adjusted) {
            <p class="note">{{ 'attemptResult.reward.adjusted' | t }}</p>
          }
        }
      </section>
    }
  `,
  styles: [
    `
      .reward {
        margin: 0 0 1rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: 0.5rem;
      }

      /* Next to the grade: no box of its own, the card around it is the frame. */
      .reward.inline {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.75rem;
        margin: 0;
        padding: 0;
        border: 0;
      }

      .heading {
        font-weight: 600;
      }

      .status,
      .note {
        margin: 0;
      }

      .note {
        margin-top: 0.5rem;
        font-size: 0.875rem;
      }

      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .chip {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.3rem 0.7rem;
        border-radius: 999px;
        font-variant-numeric: tabular-nums;
      }

      .chip-coins {
        color: var(--tpi-warning);
      }

      .chip-lives {
        color: var(--tpi-danger);
      }

      .chip-xp {
        color: var(--tpi-primary);
      }

      .chip.is-debit {
        color: var(--tpi-danger);
      }

      .chip-label {
        font-size: 0.875rem;
      }

      @media (prefers-reduced-motion: no-preference) {
        .chip {
          animation: reward-pop 600ms ease-out both;
        }

        .chip.is-debit {
          animation: reward-drop 600ms ease-out both;
        }
      }

      @keyframes reward-pop {
        from {
          opacity: 0;
          transform: scale(0.6);
        }

        to {
          opacity: 1;
          transform: scale(1);
        }
      }

      @keyframes reward-drop {
        from {
          opacity: 0;
          transform: translateY(-0.5rem);
        }

        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptRewardComponent {
  /** The settlement step to show; null while there is nothing to show. */
  readonly step = input<AttemptSettlementStep | null>(null);

  /** Whether it sits next to the grade, without a box of its own and with a "Recompensas:" heading. */
  readonly inline = input(false);

  /** Whether the settlement is still running, so assistive technology waits for the answer. */
  readonly busy = computed(() => {
    const kind = this.step()?.kind;
    return kind === 'correcting' || kind === 'settling';
  });

  /**
   * Formats a delta with its sign, e.g. "+50" or "-1".
   * @param value the signed delta
   * @returns the delta with an explicit sign for gains
   */
  signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
  }
}
