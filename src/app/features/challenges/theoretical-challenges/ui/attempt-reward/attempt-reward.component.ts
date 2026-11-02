import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericIcon, GenericItemIcon, GenericProgress } from '@2026-p4-fe/ui';

import { LifeOutcome, UsedItem } from '../../data-access/attempt-summary';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { itemArt } from '../../../../accounting/data-access/item-art';
import { TPipe } from '../../../../../core/i18n';

/** What the breakdown shows once the settlement has answered. */
interface RewardView {
  coins: number;
  xp: number;
  adjusted: boolean;
  lifeOutcome: LifeOutcome;
  livesNow: number | null;
  maxLives: number | null;
  items: readonly UsedItem[];
  itemsUnavailable: boolean;
  /** The coins ledger could not be read: the line says so instead of an amount. */
  coinsUnavailable: boolean;
}

/**
 * What the delivery earned or cost the student: coins, XP, lives and the items that applied, or
 * the reason there is nothing to show yet (correction pending, a delay). It is the right-hand
 * column of the summary of the challenge and it looks like the inventory: the same icons in the
 * same tinted boxes, the amounts in the color of each resource, and the hearts full or empty.
 * Presentational: the page runs the settlement and passes its step. Nothing is ever a lone "0":
 * coins and XP gained show as a signed number, and none gained is said in words; an attempt never
 * takes them away (a lower net after a rectification is told by the adjustment note). The text is
 * announced politely and the motion stops under reduced motion.
 */
@Component({
  selector: 'app-attempt-reward',
  imports: [GenericIcon, GenericItemIcon, GenericProgress, TPipe],
  template: `
    @if (step(); as current) {
      <section
        class="reward"
        [attr.aria-label]="'attemptResult.reward.title' | t"
        [attr.aria-busy]="busy()"
        aria-live="polite"
      >
        <!-- Without the result card above it, the reward opens its own level under the page's h1. -->
        @if (standalone()) {
          <h2 class="visually-hidden">{{ 'attemptResult.reward.title' | t }}</h2>
        }
        @switch (current.kind) {
          @case ('correcting') {
            <p class="status">{{ 'attemptResult.reward.correcting' | t }}</p>
          }
          @case ('settling') {
            <p class="status">{{ 'attemptResult.reward.settling' | t }}</p>
          }
          @case ('pending-manual') {
            <p class="status">{{ 'attemptResult.reward.pendingManual' | t }}</p>
          }
          @case ('timeout') {
            <p class="status">
              {{
                (current.reason === 'unconfirmed'
                  ? 'attemptResult.reward.unconfirmed'
                  : 'attemptResult.reward.timeout'
                ) | t
              }}
            </p>
          }
        }
        @if (view(); as v) {
          <div class="groups">
            <ul class="lines resources">
              <li class="res lives">
                <span class="res-ico" aria-hidden="true">
                  <generic-item-icon kind="heart" [size]="26" />
                </span>
                <h3 class="res-k">{{ 'attemptResult.reward.livesLabel' | t }}</h3>
                @if (v.livesNow !== null) {
                  <div class="res-v">
                    @if (v.maxLives !== null) {
                      <generic-progress
                        [hearts]="true"
                        [value]="v.livesNow"
                        [max]="v.maxLives"
                        [label]="'attemptResult.reward.livesLabel' | t"
                        size="sm"
                      />
                      <span class="res-num">{{ v.livesNow }}/{{ v.maxLives }}</span>
                    } @else {
                      <span class="res-num">{{ v.livesNow }}</span>
                    }
                  </div>
                }
                <p class="hint lives-hint">
                  {{
                    'attemptResult.reward.lives.' +
                      (v.lifeOutcome === 'shielded' ? 'unchanged' : v.lifeOutcome) | t
                  }}
                </p>
              </li>
              <li class="res coins">
                <span class="res-ico" aria-hidden="true">
                  <generic-item-icon kind="coin" [size]="26" />
                </span>
                <h3 class="res-k">{{ 'attemptResult.reward.coinsLabel' | t }}</h3>
                @if (v.coinsUnavailable) {
                  <p class="hint">{{ 'attemptResult.reward.coins.unavailable' | t }}</p>
                } @else if (v.coins > 0) {
                  <p class="res-num amount-coins">{{ signed(v.coins) }}</p>
                } @else {
                  <p class="hint">{{ 'attemptResult.reward.coins.none' | t }}</p>
                }
              </li>
              <li class="res xp">
                <span class="res-ico" aria-hidden="true">
                  <generic-icon name="star" [size]="22" />
                </span>
                <h3 class="res-k">{{ 'attemptResult.reward.xpLabel' | t }}</h3>
                @if (v.xp > 0) {
                  <p class="res-num amount-xp">{{ signed(v.xp) }}</p>
                } @else {
                  <p class="hint">{{ 'attemptResult.reward.xp.none' | t }}</p>
                }
              </li>
            </ul>
            <div class="items-col">
              <h3 class="items-heading">{{ 'attemptResult.reward.items.heading' | t }}</h3>
              @if (v.itemsUnavailable) {
                <p class="status">{{ 'attemptResult.reward.items.unavailable' | t }}</p>
              } @else if (itemRows().length === 0) {
                <p class="status items-none">{{ 'attemptResult.reward.items.none' | t }}</p>
              } @else {
                <ul class="lines items">
                  @for (row of itemRows(); track row.item.instanceId) {
                    <li class="res item">
                      <span class="res-ico" aria-hidden="true">
                        <generic-item-icon
                          [kind]="row.art.kind"
                          [tier]="row.art.tier"
                          [variant]="row.art.variant ?? 'default'"
                          [size]="26"
                        />
                      </span>
                      <h4 class="item-name">{{ row.item.name }}</h4>
                      <p class="hint">
                        @if (v.lifeOutcome === 'shielded' && row.item.type === 'SHIELD') {
                          {{ 'attemptResult.reward.lives.shielded' | t }}
                        } @else if (row.item.outcome === 'consumed') {
                          {{ 'attemptResult.reward.items.consumed' | t }}
                        } @else {
                          {{
                            'attemptResult.reward.items.charge'
                              | t: { left: row.item.remainingUses, max: row.item.maxCharges }
                          }}
                        }
                      </p>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
          @if (v.adjusted) {
            <p class="note">{{ 'attemptResult.reward.adjusted' | t }}</p>
          }
        }
      </section>
    }
  `,
  styles: [
    `
      .reward {
        display: grid;
        gap: 0.75rem;
        align-content: start;
        min-width: 0;
      }

      .items-heading {
        margin: 0;
        font-size: var(--fs-body);
      }

      .status,
      .note {
        margin: 0;
      }

      .note {
        font-size: var(--fs-ui);
      }

      .lines {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      /* The colors of the inventory: gold coins, red lives, blue XP. */
      .coins {
        --c: var(--accent-gold);
        --cf: var(--accent-gold-fill);
      }

      .lives {
        --c: var(--accent-danger);
        --cf: var(--accent-danger-fill);
      }

      .xp {
        --c: var(--accent-primary);
        --cf: var(--accent-primary-fill);
      }

      /* The same tinted box the inventory draws around each resource. */
      .res-ico {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 2.75rem;
        height: 2.75rem;
        color: var(--c);
        background: color-mix(in srgb, var(--cf) 16%, transparent);
        border: var(--border-width) solid color-mix(in srgb, var(--cf) 45%, transparent);
        border-radius: var(--radius-control);
      }

      .res-num {
        color: var(--c);
        font-family: var(--font-display);
        font-size: var(--fs-h3);
        font-variant-numeric: tabular-nums;
        line-height: 1.3;
      }

      /* One resource, as in the inventory: the icon on the left, its name and its value beside it. */
      .res {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        column-gap: var(--space-3);
        align-items: center;
        min-width: 0;
      }

      .res > .res-ico {
        grid-row: 1 / span 3;
      }

      .res-k {
        margin: 0;
        color: var(--text-muted);
        font-size: var(--fs-micro);
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }

      .res-num,
      .res-v,
      .hint,
      .item-name {
        margin: 0;
      }

      /* The resources (lives, coins, XP) one under the other, and the consumed items in a column beside them. */
      .groups {
        display: grid;
        /* The items column has a fixed width, with or without items, so the blocks never move. */
        grid-template-columns: minmax(0, 1fr) minmax(0, 21rem);
        align-items: start;
        gap: 1.5rem 3.4rem;
      }

      /* Room between the lives, the coins and the XP. */
      .lines.resources {
        gap: 1.75rem;
        /* Against the items: the resources hug the block on their right, which keeps its place. */
        justify-self: end;
        /* A fixed width too, so the gap to the items looks the same whatever the sentences say. */
        inline-size: min(100%, 15rem);
      }

      .items-col {
        /* On the right, with a fixed width: a long name breaks into two lines instead of widening the block. */
        justify-self: end;
        inline-size: 100%;
        margin-block-start: -1.75rem;
        display: grid;
        gap: 1.25rem;
        align-content: start;
        min-width: 0;
      }

      @media (width <= 40rem) {
        .groups {
          grid-template-columns: minmax(0, 1fr);
        }

        .lines.resources,
        .items-col {
          justify-self: start;
        }

        .items-col {
          margin-block-start: 0;
        }
      }

      /* Narrow on purpose: the sentence breaks into two lines. */
      .items-none {
        max-inline-size: 13rem;
      }

      .item-name {
        font-size: var(--fs-body);
        font-weight: 600;
      }

      .res-v {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        min-width: 0;
      }

      /* The sentence says what happened; it is small because the number and the hearts show it. */
      .hint {
        color: var(--text-muted);
        font-size: var(--fs-micro);
      }

      /* Each resource and item appears with a short rise; under reduced motion it is simply there. */
      @media (prefers-reduced-motion: no-preference) {
        .res {
          animation: reward-pop 400ms ease-out both;
        }
      }

      @keyframes reward-pop {
        from {
          opacity: 0;
          transform: translateY(0.25rem);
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

  /** Shown without the result card around it, so it carries its own h2 for the page outline. */
  readonly standalone = input(false);

  /** Whether the settlement is still running, so assistive technology waits for the answer. */
  readonly busy = computed(() => {
    const kind = this.step()?.kind;
    return kind === 'correcting' || kind === 'settling';
  });

  /** The breakdown of a settled or unchanged attempt; null for the steps that only have a status. */
  readonly view = computed<RewardView | null>(() => {
    const step = this.step();
    if (step?.kind === 'settled') {
      return {
        coins: step.coins,
        xp: step.xp ?? 0,
        adjusted: step.adjusted,
        lifeOutcome: step.lifeOutcome,
        livesNow: step.livesNow,
        maxLives: step.maxLives,
        items: step.items,
        itemsUnavailable: step.itemsUnavailable,
        coinsUnavailable: step.coinsUnavailable === true,
      };
    }
    if (step?.kind === 'nothing') {
      return {
        coins: 0,
        xp: 0,
        adjusted: false,
        lifeOutcome: step.lifeOutcome,
        livesNow: step.livesNow,
        maxLives: step.maxLives,
        items: step.items,
        itemsUnavailable: step.itemsUnavailable,
        coinsUnavailable: step.coinsUnavailable === true,
      };
    }
    return null;
  });

  /** The items that applied, each with the sprite the inventory draws for it. */
  readonly itemRows = computed(() =>
    (this.view()?.items ?? []).map(item => ({ item, art: itemArt(item.type, item.maxCharges) })),
  );

  /**
   * Formats a gain with its sign, e.g. "+50".
   * @param value the gain
   * @returns the gain with an explicit sign
   */
  signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
  }
}
