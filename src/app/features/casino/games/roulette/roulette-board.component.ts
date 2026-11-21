import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RouletteBetDraft, RouletteBetResult } from '../../data-access/casino-play.models';
import { plainNumber, unitAmount } from '../../data-access/casino-room-display';
import { RouletteBetType, RouletteConfig } from '../../data-access/casino.models';
import {
  ChipColorTier,
  ROULETTE_COLUMN_SPOTS,
  ROULETTE_DOZEN_SPOTS,
  ROULETTE_GRID_ROWS,
  ROULETTE_OUTSIDE_SPOTS,
  ROULETTE_ZERO_SPOT,
  RouletteSpot,
  chipColorTier,
  spotId,
  totalBoardStake,
} from './roulette-board.model';

/** Interaction mode for clicking cells on the betting layout. */
export type RouletteBoardMode = 'place' | 'remove';

/**
 * Accessible European single-zero roulette betting board rendered in DOM.
 *
 * Every betting cell is a kit-styled button (`button[genericButton]`) wrapped in a
 * `GenericTooltip` showing its room payout on hover/focus, with keyboard support,
 * right-click or toggleable "remove" mode, clay-chip denomination selector, dolly highlight
 * on the winning number, and winning/losing chip animations.
 */
@Component({
  selector: 'app-roulette-board',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericSegmented,
    GenericTooltip,
    TPipe,
  ],
  templateUrl: './roulette-board.component.html',
  styleUrls: ['./roulette-board.component.css', './roulette-board-chips.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouletteBoardComponent {
  private readonly i18n = inject(I18nPort);

  /** Roulette room configuration (enabled bet types, payouts, caps). */
  readonly config = input.required<RouletteConfig>();

  /** Available chips in the active session. */
  readonly chips = input.required<number>();

  /** Current bets placed on the board. */
  readonly bets = input<readonly RouletteBetDraft[]>([]);

  /** Available chip denominations derived from room limits. */
  readonly denominations = input.required<readonly number[]>();

  /** Currently selected chip denomination. */
  readonly selectedChip = input.required<number>();

  /** Active click mode (`'place'` adds a chip, `'remove'` removes one). */
  readonly boardMode = input<RouletteBoardMode>('place');

  /** Locks all board interactions while spinning or showing a settled result. */
  readonly locked = input(false);

  /** True while the wheel is spinning (changes primary CTA copy). */
  readonly spinning = input(false);

  /** True when the spin button can trigger a spin immediately. */
  readonly canSpin = input(false);

  /** True when a previous spun board exists for "Repetir última". */
  readonly canRepeat = input(false);

  /** True when doubling the current board is possible. */
  readonly canDouble = input(false);

  /** Winning pocket number highlighted during result display, or `null`. */
  readonly winningNumber = input<number | null>(null);

  /** Per-bet settlement outcomes for animating winning/losing chips, or empty. */
  readonly settledResults = input<readonly RouletteBetResult[]>([]);

  readonly spotInteract = output<{ readonly spot: RouletteSpot; readonly remove: boolean }>();
  readonly selectedChipChange = output<number>();
  readonly boardModeChange = output<RouletteBoardMode>();
  readonly spinClick = output<void>();
  readonly clearClick = output<void>();
  readonly repeatClick = output<void>();
  readonly doubleClick = output<void>();

  protected readonly zeroSpot = ROULETTE_ZERO_SPOT;
  protected readonly gridRows = ROULETTE_GRID_ROWS;
  protected readonly columnSpots = ROULETTE_COLUMN_SPOTS;
  protected readonly dozenSpots = ROULETTE_DOZEN_SPOTS;
  protected readonly outsideSpots = ROULETTE_OUTSIDE_SPOTS;

  protected readonly totalStake = computed(() => totalBoardStake(this.bets()));

  protected readonly betAmountById = computed(() => {
    const map = new Map<string, number>();
    for (const bet of this.bets()) {
      const key = spotId(bet.type, bet.selection);
      map.set(key, (map.get(key) ?? 0) + bet.amount);
    }
    return map;
  });

  protected readonly settledOutcomeById = computed(() => {
    const map = new Map<string, 'won' | 'lost'>();
    for (const item of this.settledResults()) {
      map.set(spotId(item.type, item.selection), item.won ? 'won' : 'lost');
    }
    return map;
  });

  protected readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'place', label: this.i18n.t('casino.roulette.controls.modePlace') },
      { value: 'remove', label: this.i18n.t('casino.roulette.controls.modeRemove') },
    ];
  });

  protected readonly limitsSummary = computed(() => {
    this.i18n.lang();
    const cfg = this.config();
    return this.i18n.t('casino.roulette.board.limitsLine', {
      min: plainNumber(this.i18n, cfg.minBet),
      max: plainNumber(this.i18n, cfg.maxBetPerSpin),
    });
  });

  protected readonly totalChipsText = computed(() => {
    this.i18n.lang();
    return unitAmount(this.i18n, 'chip', this.totalStake());
  });

  protected readonly remainingChipsText = computed(() => {
    this.i18n.lang();
    const remaining = Math.max(0, this.chips() - this.totalStake());
    return unitAmount(this.i18n, 'chip', remaining);
  });

  protected isTypeEnabled(type: RouletteBetType): boolean {
    return this.config().payoutByType?.[type] !== undefined;
  }

  protected isCellDisabled(type: RouletteBetType): boolean {
    return this.locked() || !this.isTypeEnabled(type);
  }

  protected amountOf(spot: RouletteSpot): number {
    return this.betAmountById().get(spot.id) ?? 0;
  }

  protected outcomeOf(spot: RouletteSpot): 'won' | 'lost' | null {
    return this.settledOutcomeById().get(spot.id) ?? null;
  }

  protected chipTierOf(amount: number): ChipColorTier {
    return chipColorTier(amount);
  }

  protected onCellClick(spot: RouletteSpot): void {
    if (this.isCellDisabled(spot.type)) return;
    this.spotInteract.emit({ spot, remove: this.boardMode() === 'remove' });
  }

  protected onCellContextMenu(event: MouseEvent, spot: RouletteSpot): void {
    event.preventDefault();
    if (this.isCellDisabled(spot.type)) return;
    this.spotInteract.emit({ spot, remove: true });
  }

  protected onModeValueChange(next: string): void {
    if (next === 'place' || next === 'remove') {
      this.boardModeChange.emit(next);
    }
  }

  protected outsideLabel(spot: RouletteSpot): string {
    this.i18n.lang();
    switch (spot.type) {
      case 'LOW':
        return this.i18n.t('casino.roulette.board.lowShort');
      case 'EVEN':
        return this.i18n.t('casino.roulette.board.evenShort');
      case 'RED':
        return this.i18n.t('casino.roulette.board.redShort');
      case 'BLACK':
        return this.i18n.t('casino.roulette.board.blackShort');
      case 'ODD':
        return this.i18n.t('casino.roulette.board.oddShort');
      case 'HIGH':
        return this.i18n.t('casino.roulette.board.highShort');
      default:
        return '';
    }
  }

  protected dozenLabel(selection: number | null): string {
    this.i18n.lang();
    if (selection === 1) return this.i18n.t('casino.roulette.board.dozen1');
    if (selection === 2) return this.i18n.t('casino.roulette.board.dozen2');
    return this.i18n.t('casino.roulette.board.dozen3');
  }

  protected spotAriaLabel(spot: RouletteSpot): string {
    this.i18n.lang();
    const name = this.spotDisplayName(spot);
    const placed = this.amountOf(spot);
    if (!this.isTypeEnabled(spot.type)) {
      return this.i18n.t('casino.roulette.board.cellAriaDisabled', { name });
    }
    if (placed > 0) {
      return this.i18n.t('casino.roulette.board.cellAriaWithBet', {
        name,
        chips: unitAmount(this.i18n, 'chip', placed),
      });
    }
    return this.i18n.t('casino.roulette.board.cellAriaEmpty', { name });
  }

  protected cellTooltip(spot: RouletteSpot): string {
    this.i18n.lang();
    const payout = this.config().payoutByType?.[spot.type];
    if (payout === undefined) {
      return this.i18n.t('casino.roulette.board.disabledTooltip');
    }
    const cap = this.config().maxBetByType?.[spot.type];
    if (cap !== undefined) {
      return this.i18n.t('casino.roulette.board.payoutWithCapTooltip', {
        payout: plainNumber(this.i18n, payout),
        cap: unitAmount(this.i18n, 'chip', cap),
      });
    }
    return this.i18n.t('casino.roulette.board.payoutTooltip', {
      payout: plainNumber(this.i18n, payout),
    });
  }

  protected chipAriaLabel(denomination: number): string {
    this.i18n.lang();
    // Name the chip by its value only: 'Ficha de 10', never 'Ficha de 10 fichas'.
    return this.i18n.t('casino.roulette.controls.chipAria', {
      chips: plainNumber(this.i18n, denomination),
    });
  }

  private spotDisplayName(spot: RouletteSpot): string {
    switch (spot.type) {
      case 'STRAIGHT':
        return this.i18n.t('casino.roulette.board.straightName', { n: spot.selection ?? 0 });
      case 'DOZEN':
        return this.i18n.t('casino.roulette.board.dozenName', { n: spot.selection ?? 1 });
      case 'COLUMN':
        return this.i18n.t('casino.roulette.board.columnName', { n: spot.selection ?? 1 });
      case 'RED':
        return this.i18n.t('casino.betType.red');
      case 'BLACK':
        return this.i18n.t('casino.betType.black');
      case 'EVEN':
        return this.i18n.t('casino.betType.even');
      case 'ODD':
        return this.i18n.t('casino.betType.odd');
      case 'LOW':
        return this.i18n.t('casino.betType.low');
      case 'HIGH':
        return this.i18n.t('casino.betType.high');
    }
  }
}
