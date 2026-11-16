import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButtonStyle, GenericIcon, GenericItemIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { ArcadeSpaceFrameComponent } from './arcade-space-frame.component';
import { ArcadeMeadowFrameComponent } from './arcade-meadow-frame.component';
import { ArcadePirateFrameComponent } from './arcade-pirate-frame.component';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import {
  AttemptItemsView,
  itemsPendingNoteKey,
  itemsWaitExpired,
  lifeOutcomeWithItems,
} from '../../data-access/attempt-summary';
import { itemRowsOf } from '../../data-access/item-rows';

/** How long the amount of coins takes to count up from 0 to the prize. */
export const COIN_COUNT_MS = 1600;

/** Tick of the count; coarse on purpose, the digits of a pixel sign do not need more. */
const COUNT_TICK_MS = 50;

@Component({
  selector: 'section[arcadeFinishSign]',
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericItemIcon,
    TPipe,
    ArcadePirateFrameComponent,
    ArcadeMeadowFrameComponent,
    ArcadeSpaceFrameComponent,
  ],
  templateUrl: './arcade-finish-sign.component.html',
  styleUrl: './arcade-finish-sign.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeFinishSignComponent {
  /** Art-backed panels share institutional button sizes and their scene's palette. */
  readonly themedActions = input(false);
  readonly pirate = input(false);
  readonly meadow = input(false);
  readonly space = input(false);
  readonly emptySubmission = input(false);
  readonly score = input.required<number>();
  readonly total = input.required<number>();
  readonly grade = input<string | null>(null);
  /** The attempt waits for the professor to grade some answers: no grade yet, only what was corrected. */
  readonly awaitingReview = input(false);
  /** How many answers the professor still has to grade; only said while the attempt is under review. */
  readonly pendingCount = input(0);
  /** Whether the attempt's course is known, which the way out then leads back to; else it leads home. */
  readonly hasCourse = input(false);
  /**
   * What the delivery changed in the account: while it is calculated the sign says so, and once it
   * came in the coins count up to the prize, with the rain of coins over the scene.
   */
  readonly reward = input<AttemptSettlementStep | null>(null);
  /**
   * The items the attempt consumed, the same read the classic summary draws; null when the summary
   * could not be read, so the sign says the items are unknown instead of "none".
   */
  readonly items = input<AttemptItemsView | null>(null);
  /** The summary of the items is still being read. */
  readonly itemsLoading = input(false);
  /**
   * Whether the professor shows the correction: when not, the sign gives the grade and the reward
   * only, with no score and no way to the answers.
   */
  readonly correctionVisible = input(true);
  readonly detail = output<void>();
  readonly back = output<void>();

  /** The coins shown now: they climb from 0 to the prize while the rain falls. */
  protected readonly shownCoins = signal(0);

  /** Whether the prize is still being calculated (correction or movements pending). */
  protected readonly calculating = computed(() => {
    const kind = this.reward()?.kind;
    return kind === 'correcting' || kind === 'settling';
  });

  /** The wait for the items ran out: the note stops saying they are being confirmed. */
  private readonly waitExpired = itemsWaitExpired(this.calculating);

  /** The note under the items: "still confirming" only while the attempt has no final result. */
  protected readonly pendingNote = computed(() =>
    itemsPendingNoteKey(this.items()?.pending === true, this.calculating(), this.waitExpired()),
  );

  /** The coins won; 0 unless the attempt passed, so a failed or unknown verdict shows none. */
  protected readonly coinsWon = computed(() => {
    const step = this.reward();
    return step?.kind === 'settled' && step.passed ? step.coins : 0;
  });

  /** The lives lost or won, shown beside the coins. */
  protected readonly livesChange = computed(() => {
    const step = this.reward();
    return step?.kind === 'settled' ? step.lives : 0;
  });

  /** The experience Motor awarded; 0 while it does not report it, so no chip says "+0". */
  protected readonly xpWon = computed(() => {
    const step = this.reward();
    return step?.kind === 'settled' ? (step.xp ?? 0) : 0;
  });

  /** The consumed items, with the sentence of what each did, as the classic summary words them. */
  protected readonly itemRows = computed(() => {
    const step = this.reward();
    const consumed = this.items()?.consumed ?? [];
    const shielded =
      step?.kind === 'settled' &&
      lifeOutcomeWithItems(step.lifeOutcome, step.verdict, consumed) === 'shielded';
    return itemRowsOf(consumed, shielded);
  });

  constructor() {
    effect(onCleanup => {
      const target = this.coinsWon();
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (target <= 0 || reduced) {
        this.shownCoins.set(target);
        return;
      }
      const startedAt = Date.now();
      this.shownCoins.set(0);
      const timer = setInterval(() => {
        const progress = Math.min(1, (Date.now() - startedAt) / COIN_COUNT_MS);
        this.shownCoins.set(Math.round(target * progress));
        if (progress >= 1) clearInterval(timer);
      }, COUNT_TICK_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /**
   * Formats a change with its sign, e.g. "+50" or "-1".
   * @param value the signed amount
   * @returns the amount with an explicit sign for gains
   */
  protected signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
  }
}
