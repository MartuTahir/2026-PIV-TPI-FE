import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCountdownTimer,
  GenericIcon,
  GenericInput,
} from '@2026-p4-fe/ui';
import type { GenericIconName } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { BlackjackAction, CasinoTablePhase } from '../../data-access/casino-play.models';
import { plainNumber, unitAmount } from '../../data-access/casino-room-display';
import {
  BLACKJACK_ACTION_SHORTCUTS,
  BlackjackSeatDisplay,
  availableChipDenominations,
  validateBlackjackBet,
} from './blackjack-table.state';

type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost';

interface ActionButtonSpec {
  readonly action: BlackjackAction;
  readonly shortcut: string;
  readonly labelKey: string;
  readonly variant: ButtonVariant;
  readonly icon: GenericIconName;
}

const ACTION_SPECS: Readonly<
  Record<BlackjackAction, Omit<ActionButtonSpec, 'action' | 'shortcut'>>
> = {
  HIT: {
    labelKey: 'casino.blackjack.actions.hit',
    variant: 'primary',
    icon: 'plus',
  },
  STAND: {
    labelKey: 'casino.blackjack.actions.stand',
    variant: 'secondary',
    icon: 'check',
  },
  DOUBLE: {
    labelKey: 'casino.blackjack.actions.double',
    variant: 'gold',
    icon: 'trending-up',
  },
  SPLIT: {
    labelKey: 'casino.blackjack.actions.split',
    variant: 'secondary',
    icon: 'sliders',
  },
  INSURANCE: {
    labelKey: 'casino.blackjack.actions.insurance',
    variant: 'gold',
    icon: 'lock',
  },
};

/**
 * Presentational control bar for Blackjack:
 * - In `WAITING` / `BETTING`, renders the clay-chip denomination selector, exact bet input,
 *   repeat-bet button, betting window countdown, and who already placed a bet.
 * - In `PLAYING`, renders the large legal-actions bar with keyboard shortcuts (`H`, `S`, `D`,
 *   `P`, `I`) when it is the student's turn, or the current-turn banner + countdown otherwise.
 */
@Component({
  selector: 'app-blackjack-controls',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCountdownTimer,
    GenericIcon,
    GenericInput,
    TPipe,
  ],
  templateUrl: './blackjack-controls.component.html',
  styleUrl: './blackjack-controls.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlackjackControlsComponent {
  private readonly i18n = inject(I18nPort);

  readonly phase = input.required<CasinoTablePhase>();
  readonly phaseDeadline = input<string | null>(null);
  readonly minBet = input.required<number>();
  readonly maxBet = input.required<number>();
  readonly chips = input.required<number>();
  readonly betAmount = input.required<number>();
  readonly lastBetAmount = input<number | null>(null);
  readonly canBet = input(false);
  readonly myPlacedBet = input<number | null>(null);
  readonly isMyTurn = input(false);
  readonly currentTurnSeat = input<number | null>(null);
  readonly currentTurnIsMe = input(false);
  readonly legalActions = input<readonly BlackjackAction[]>([]);
  readonly busy = input(false);
  readonly roomClosed = input(false);
  readonly seats = input<readonly BlackjackSeatDisplay[]>([]);

  readonly betAmountChange = output<number>();
  readonly placeBet = output<number>();
  readonly repeatBet = output<void>();
  readonly takeAction = output<BlackjackAction>();
  readonly deadlineExpired = output<void>();

  protected readonly denominations = computed<readonly number[]>(() =>
    availableChipDenominations(this.minBet(), this.maxBet()),
  );

  protected readonly betInputValue = computed(() => String(this.betAmount()));

  protected readonly betValidation = computed(() =>
    validateBlackjackBet(
      this.betAmount(),
      { minBet: this.minBet(), maxBet: this.maxBet() },
      this.chips(),
    ),
  );

  protected readonly maxAllowedBet = computed(() => Math.min(this.maxBet(), this.chips()));

  protected readonly canRepeatBet = computed(() => {
    const prev = this.lastBetAmount();
    if (!prev || !this.canBet() || this.busy()) return false;
    return validateBlackjackBet(
      prev,
      { minBet: this.minBet(), maxBet: this.maxBet() },
      this.chips(),
    ).ok;
  });

  protected readonly bettors = computed(() => this.seats().filter(seat => seat.hasBet));

  protected readonly actionButtons = computed<readonly ActionButtonSpec[]>(() =>
    this.legalActions().map(action => ({
      action,
      shortcut: BLACKJACK_ACTION_SHORTCUTS[action],
      ...ACTION_SPECS[action],
    })),
  );

  protected readonly betRangeHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.blackjack.bet.rangeHint', {
      min: plainNumber(this.i18n, this.minBet()),
      max: plainNumber(this.i18n, this.maxBet()),
    });
  });

  protected readonly betValidationError = computed(() => {
    this.i18n.lang();
    if (!this.canBet() || this.betAmount() === 0) return '';
    const check = this.betValidation();
    if (check.ok || !check.reason) return '';
    return this.i18n.t(`casino.blackjack.bet.validation.${check.reason}`, {
      min: plainNumber(this.i18n, this.minBet()),
      max: plainNumber(this.i18n, this.maxBet()),
    });
  });

  protected readonly turnLabel = computed(() => {
    this.i18n.lang();
    const seatNo = this.currentTurnSeat();
    if (seatNo === null) return this.i18n.t('casino.blackjack.turn.dealerPlaying');
    if (this.currentTurnIsMe()) return this.i18n.t('casino.blackjack.turn.yours');
    return this.i18n.t('casino.blackjack.turn.other', { number: seatNo });
  });

  protected addChip(denomination: number): void {
    const cap = Math.max(this.minBet(), this.maxAllowedBet());
    const next = Math.min(cap, this.betAmount() + denomination);
    this.betAmountChange.emit(next);
  }

  protected onAmountInput(raw: string): void {
    const trimmed = raw.trim();
    if (trimmed === '') {
      this.betAmountChange.emit(0);
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    this.betAmountChange.emit(parsed);
  }

  protected setMinBet(): void {
    this.betAmountChange.emit(this.minBet());
  }

  protected setMaxBet(): void {
    if (this.maxAllowedBet() >= this.minBet()) {
      this.betAmountChange.emit(this.maxAllowedBet());
    }
  }

  protected clearBet(): void {
    this.betAmountChange.emit(0);
  }

  protected submitBet(): void {
    if (!this.canBet() || this.busy() || !this.betValidation().ok) return;
    this.placeBet.emit(this.betAmount());
  }

  protected chipClass(denomination: number): string {
    if (denomination >= 1000) return 'chip-1000';
    if (denomination >= 500) return 'chip-500';
    if (denomination >= 100) return 'chip-100';
    if (denomination >= 25) return 'chip-25';
    if (denomination >= 5) return 'chip-5';
    return 'chip-1';
  }

  protected chipsText(amount: number): string {
    this.i18n.lang();
    return unitAmount(this.i18n, 'chip', amount);
  }

  protected bettorName(seat: BlackjackSeatDisplay): string {
    this.i18n.lang();
    return seat.isMe
      ? this.i18n.t('casino.blackjack.seat.you')
      : this.i18n.t('casino.blackjack.seat.player', { number: seat.seatNo });
  }
}
