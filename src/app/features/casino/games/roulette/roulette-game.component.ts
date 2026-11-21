import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinDelta,
  GenericCountdownTimer,
  GenericLiveAnnouncer,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { extractMarketSlug } from '../../../marketplace/data-access/market-api-error';
import { casinoErrorText } from '../../data-access/casino-errors';
import {
  CasinoSavedPlay,
  CasinoSession,
  RouletteBetDraft,
  RouletteBetResult,
  RouletteColor,
  RouletteSpinResult,
} from '../../data-access/casino-play.models';
import { plainNumber, unitAmount } from '../../data-access/casino-room-display';
import { CasinoRouletteService } from '../../data-access/casino-roulette.service';
import {
  CasinoSavedPlaysStore,
  RouletteFitReason,
} from '../../data-access/casino-saved-plays.store';
import { CasinoRoom, RouletteConfig } from '../../data-access/casino.models';
import { CasinoCanvasComponent, CasinoStage } from '../../ui/casino-3d';
import { CasinoSavedPlaysComponent } from '../../ui/casino-saved-plays/casino-saved-plays.component';
import { RouletteBoardComponent, RouletteBoardMode } from './roulette-board.component';
import {
  ROULETTE_HISTORY_LIMIT,
  ROULETTE_WINDOW_SECONDS,
  RouletteHistoryEntry,
  RouletteSpot,
  addChipToBoard,
  applyRoulettePlay,
  deriveChipDenominations,
  doubleBoard,
  removeChipFromBoard,
  spotId,
  totalBoardStake,
  validateBoardForSpin,
} from './roulette-board.model';
import {
  ROULETTE_CAMERA_POSITION,
  ROULETTE_CAMERA_TARGET,
  RouletteWheelScene,
} from './roulette-wheel';
import { RouletteWheel2dComponent } from './roulette-wheel-2d.component';
import {
  WHEEL_SPIN_DURATION_SECONDS,
  WHEEL_SPIN_REDUCED_DURATION_SECONDS,
} from './roulette-wheel.model';

type RoulettePhase = 'betting' | 'spinning' | 'result' | 'closed';

interface RouletteNotice {
  readonly tone: 'info' | 'warning' | 'danger';
  readonly text: string;
}

interface RouletteRoundOutcome {
  readonly number: number;
  readonly color: RouletteColor;
  readonly staked: number;
  readonly returned: number;
  readonly net: number;
  readonly bets: readonly RouletteBetResult[];
}

const FALLBACK_CONFIG: RouletteConfig = {
  minBuyIn: 10,
  maxBuyIn: 100,
  maxCashOut: 500,
  minBet: 1,
  maxBetPerSpin: 50,
  maxBetByType: {},
  payoutByType: {},
};

/**
 * Interactive European single-zero roulette game container for the student play page.
 *
 * Hosts the 3D European wheel (with automatic 2D fallback when WebGL is unavailable),
 * the 30-second betting window (`GenericCountdownTimer`), the accessible DOM betting board,
 * recent winning numbers strip, live screen-reader announcements, and the "Mis jugadas"
 * saved-plays side panel.
 */
@Component({
  selector: 'app-roulette-game',
  imports: [
    CasinoCanvasComponent,
    CasinoSavedPlaysComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCoinDelta,
    GenericCountdownTimer,
    RouletteBoardComponent,
    RouletteWheel2dComponent,
    TPipe,
  ],
  templateUrl: './roulette-game.component.html',
  styleUrl: './roulette-game.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouletteGameComponent {
  private readonly i18n = inject(I18nPort);
  private readonly rouletteService = inject(CasinoRouletteService);
  private readonly savedPlaysStore = inject(CasinoSavedPlaysStore);
  private readonly announcer = inject(GenericLiveAnnouncer);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  readonly room = input.required<CasinoRoom>();
  readonly session = input.required<CasinoSession>();
  /** A page dialog (rules, cash-out) covers the table: hold the window and keep the result. */
  readonly interrupted = input(false);

  readonly chipsChange = output<number>();
  readonly sessionChange = output<CasinoSession>();

  private readonly countdownRef = viewChild(GenericCountdownTimer);

  protected readonly windowSeconds = ROULETTE_WINDOW_SECONDS;
  protected readonly windowRemaining = signal(ROULETTE_WINDOW_SECONDS);
  protected readonly stageOptions = {
    cameraPosition: ROULETTE_CAMERA_POSITION,
    cameraTarget: ROULETTE_CAMERA_TARGET,
    fov: 38,
  };

  protected readonly use2dFallback = signal(false);
  protected readonly phase = signal<RoulettePhase>('betting');
  protected readonly bets = signal<readonly RouletteBetDraft[]>([]);
  protected readonly lastSpunBets = signal<readonly RouletteBetDraft[]>([]);
  protected readonly boardMode = signal<RouletteBoardMode>('place');
  protected readonly history = signal<readonly RouletteHistoryEntry[]>([]);
  protected readonly roundOutcome = signal<RouletteRoundOutcome | null>(null);
  protected readonly notice = signal<RouletteNotice | null>(null);
  protected readonly liveAnnouncement = signal('');

  /** Betting board dock below the wheel; collapsing it gives the 3D table the whole stage. */
  protected readonly boardOpen = signal(true);
  /** "Mis jugadas" panel: a side column on wide screens, a sheet over the stage on narrow ones. */
  protected readonly savedPlaysOpen = signal(
    typeof matchMedia === 'function' && matchMedia('(width > 1040px)').matches,
  );
  /** Result announcement held while a dialog covered the table; re-announced on close (R15). */
  private heldResult: string | null = null;

  /** 2D wheel animation state. */
  protected readonly wheel2dNumber = signal<number | null>(null);
  protected readonly wheel2dColor = signal<RouletteColor | null>(null);
  protected readonly wheel2dGeneration = signal(0);

  protected readonly savedPlays = this.savedPlaysStore.plays;
  protected readonly savedPlaysLoading = this.savedPlaysStore.loading;
  protected readonly savedPlaysBusy = this.savedPlaysStore.busy;
  protected readonly savedPlaysError = this.savedPlaysStore.error;
  protected readonly savedPlaysUnavailable = this.savedPlaysStore.unavailable;

  protected readonly config = computed<RouletteConfig>(() => {
    const current = this.room();
    return current.game === 'ROULETTE' ? current.config : FALLBACK_CONFIG;
  });

  protected readonly denominations = computed(() =>
    deriveChipDenominations(this.config().minBet, this.config().maxBetPerSpin),
  );

  protected readonly selectedChip = linkedSignal(() => this.denominations()[0] ?? 1);

  protected readonly boardFit = computed(() =>
    validateBoardForSpin(this.bets(), this.config(), this.session().chips),
  );

  protected readonly locked = computed(
    () => this.phase() !== 'betting' || this.session().status !== 'ACTIVE',
  );

  protected readonly timerPaused = computed(
    () => this.phase() !== 'betting' || this.session().status !== 'ACTIVE' || this.interrupted(),
  );

  protected readonly canSpin = computed(() => !this.locked() && this.boardFit().ok);

  protected readonly canSavePlay = computed(() => !this.locked() && this.boardFit().ok);

  protected readonly canRepeat = computed(() => !this.locked() && this.lastSpunBets().length > 0);

  protected readonly canDouble = computed(() => {
    if (this.locked() || this.bets().length === 0) return false;
    return doubleBoard(this.bets(), this.config(), this.session().chips).ok;
  });

  protected readonly croupierKey = computed(() => {
    switch (this.phase()) {
      case 'spinning':
        return 'casino.3d.rouletteNoMoreBets';
      case 'result':
        return 'casino.roulette.croupier.resultReady';
      case 'closed':
        return 'casino.roulette.croupier.sessionEnded';
      default:
        return 'casino.3d.roulettePlaceBets';
    }
  });

  protected readonly windowUrgent = computed(
    () => this.phase() === 'betting' && this.windowRemaining() <= 10,
  );

  protected readonly croupierTone = computed<'primary' | 'gold' | 'success' | 'danger' | 'neutral'>(
    () => {
      switch (this.phase()) {
        case 'spinning':
          return 'gold';
        case 'result':
          return 'success';
        case 'closed':
          return 'neutral';
        default:
          return this.windowUrgent() ? 'danger' : 'primary';
      }
    },
  );

  private wheelScene: RouletteWheelScene | null = null;
  private spinSub: Subscription | null = null;
  private fallbackSpinTimer: ReturnType<typeof setTimeout> | null = null;
  private nextRoundTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    effect(() => {
      const id = this.courseId();
      if (!id) return;
      untracked(() => this.savedPlaysStore.bind(id, 'ROULETTE'));
    });

    // Dialog closed after a spin landed behind it: show and announce that result now.
    effect(() => {
      if (this.interrupted()) return;
      untracked(() => this.releaseHeldResult());
    });

    effect(() => {
      if (this.session().status !== 'ACTIVE') {
        this.phase.set('closed');
      }
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.clearPendingTimers();
      this.spinSub?.unsubscribe();
      this.spinSub = null;
      this.wheelScene?.dispose();
      this.wheelScene = null;
    });
  }

  /** WebGL lost: dispose the wheel so an in-flight `spin()` resolves and the 2D wheel takes over. */
  protected onStageUnavailable(): void {
    this.wheelScene?.dispose();
    this.wheelScene = null;
    this.use2dFallback.set(true);
  }

  protected onStageReady(stage: CasinoStage): void {
    this.wheelScene?.dispose();
    this.wheelScene = new RouletteWheelScene(stage, {
      feltLabels: {
        firstTwelve: this.i18n.t('casino.roulette.board.dozen1'),
        secondTwelve: this.i18n.t('casino.roulette.board.dozen2'),
        thirdTwelve: this.i18n.t('casino.roulette.board.dozen3'),
        low: this.i18n.t('casino.roulette.board.lowShort'),
        high: this.i18n.t('casino.roulette.board.highShort'),
        even: this.i18n.t('casino.roulette.board.evenShort'),
        odd: this.i18n.t('casino.roulette.board.oddShort'),
        twoToOne: this.i18n.t('casino.roulette.board.twoToOne'),
      },
    });
    if (this.bets().length > 0) {
      this.wheelScene.syncBets(this.bets());
    }
  }

  protected onSpotInteract(event: { readonly spot: RouletteSpot; readonly remove: boolean }): void {
    if (this.locked()) return;

    const amount = this.selectedChip();
    if (event.remove) {
      const next = removeChipFromBoard(this.bets(), event.spot, amount);
      this.bets.set(next);
      this.notice.set(null);
      this.wheelScene?.syncBets(next, new Set());
      return;
    }

    const result = addChipToBoard(
      this.bets(),
      event.spot,
      amount,
      this.config(),
      this.session().chips,
    );
    if (!result.ok) {
      this.showBlockedReason(result.reason);
      return;
    }

    this.bets.set(result.bets);
    this.notice.set(null);
    this.wheelScene?.syncBets(result.bets, new Set([event.spot.id]));
  }

  protected onClearBoard(): void {
    if (this.locked() || this.bets().length === 0) return;
    this.bets.set([]);
    this.notice.set(null);
    this.wheelScene?.syncBets([]);
    this.announce(this.i18n.t('casino.roulette.announcements.boardCleared'));
  }

  protected onRepeatLast(): void {
    if (this.locked()) return;
    const previous = this.lastSpunBets();
    if (previous.length === 0) return;

    const applied = applyRoulettePlay(previous, this.config(), this.session().chips);
    if (!applied.ok) {
      this.showBlockedReason(applied.reason);
      return;
    }

    this.bets.set(applied.bets);
    this.notice.set(null);
    this.wheelScene?.syncBets(applied.bets);
    this.announce(this.i18n.t('casino.roulette.announcements.lastRepeated'));
  }

  protected onDoubleBoard(): void {
    if (this.locked()) return;
    const result = doubleBoard(this.bets(), this.config(), this.session().chips);
    if (!result.ok) {
      this.showBlockedReason(result.reason);
      return;
    }

    this.bets.set(result.bets);
    this.notice.set(null);
    this.wheelScene?.syncBets(result.bets);
    this.announce(this.i18n.t('casino.roulette.announcements.boardDoubled'));
  }

  protected toggleBoard(): void {
    this.boardOpen.update(open => !open);
  }

  protected toggleSavedPlays(): void {
    this.savedPlaysOpen.update(open => !open);
  }

  protected onSpinRequested(): void {
    this.triggerSpin(false);
  }

  protected onWindowTick(remainingSeconds: number): void {
    this.windowRemaining.set(remainingSeconds);
  }

  protected onWindowExpired(): void {
    if (this.phase() !== 'betting' || this.session().status !== 'ACTIVE') return;

    if (this.bets().length === 0) {
      const msg = this.i18n.t('casino.roulette.window.restartedNoBets');
      this.notice.set({ tone: 'info', text: msg });
      this.announce(msg);
      this.windowRemaining.set(ROULETTE_WINDOW_SECONDS);
      this.countdownRef()?.restart();
      return;
    }

    this.triggerSpin(true);
  }

  protected onSavePlay(name: string): void {
    if (!this.canSavePlay()) return;
    this.savedPlaysStore.save(name, { bets: this.bets() });
  }

  protected onApplySavedPlay(play: CasinoSavedPlay): void {
    if (play.game !== 'ROULETTE') return;
    if (this.locked()) {
      const msg = this.i18n.t('casino.roulette.notices.lockedDuringSpin');
      this.notice.set({ tone: 'warning', text: msg });
      this.announce(msg);
      return;
    }

    const applied = applyRoulettePlay(play.payload.bets, this.config(), this.session().chips);
    if (!applied.ok) {
      const reasonText = this.fitReasonMessage(applied.reason);
      const msg = this.i18n.t('casino.roulette.notices.savedPlayCannotApply', {
        name: play.name,
        reason: reasonText,
      });
      this.notice.set({ tone: 'warning', text: msg });
      this.announce(msg);
      return;
    }

    this.bets.set(applied.bets);
    this.notice.set(null);
    this.wheelScene?.syncBets(applied.bets);
    this.announce(
      this.i18n.t('casino.roulette.announcements.savedPlayApplied', { name: play.name }),
    );
  }

  protected onRenameSavedPlay(event: { id: number; name: string }): void {
    this.savedPlaysStore.rename(event.id, event.name);
  }

  protected onRemoveSavedPlay(id: number): void {
    this.savedPlaysStore.remove(id);
  }

  protected colorLabel(color: RouletteColor): string {
    this.i18n.lang();
    if (color === 'GREEN') return this.i18n.t('casino.roulette.colors.green');
    if (color === 'RED') return this.i18n.t('casino.roulette.colors.red');
    return this.i18n.t('casino.roulette.colors.black');
  }

  protected historyAriaLabel(entry: RouletteHistoryEntry): string {
    return this.i18n.t('casino.roulette.history.itemAria', {
      number: entry.number,
      color: this.colorLabel(entry.color),
    });
  }

  private triggerSpin(autoTriggered: boolean): void {
    if (this.phase() !== 'betting' || this.session().status !== 'ACTIVE') return;

    const placedBets = this.bets();
    const fit = validateBoardForSpin(placedBets, this.config(), this.session().chips);
    if (!fit.ok) {
      this.showBlockedReason(fit.reason);
      if (autoTriggered) {
        this.windowRemaining.set(ROULETTE_WINDOW_SECONDS);
        this.countdownRef()?.restart();
      }
      return;
    }

    this.clearPendingTimers();
    this.phase.set('spinning');
    this.notice.set(null);
    this.roundOutcome.set(null);
    this.lastSpunBets.set(placedBets);
    this.announce(this.i18n.t('casino.roulette.announcements.noMoreBets'));

    this.wheelScene?.startPreSpin();
    this.wheel2dGeneration.update(g => g + 1);

    this.spinSub?.unsubscribe();
    this.spinSub = this.rouletteService
      .spin(this.courseId(), this.session().sessionId, placedBets)
      .subscribe({
        next: result => {
          void this.completeSpin(result, placedBets);
        },
        error: (failure: unknown) => {
          this.handleSpinError(failure);
        },
      });
  }

  private async completeSpin(
    result: RouletteSpinResult,
    placedBets: readonly RouletteBetDraft[],
  ): Promise<void> {
    this.wheel2dNumber.set(result.number);
    this.wheel2dColor.set(result.color);

    if (this.wheelScene && !this.use2dFallback()) {
      await this.wheelScene.spin(result.number);
    } else {
      await this.waitFallbackSpin();
    }

    if (this.destroyed) return;

    const staked = totalBoardStake(placedBets);
    const returned = result.bets.reduce((sum, item) => sum + item.returned, 0);
    const net = returned - staked;

    this.roundOutcome.set({
      number: result.number,
      color: result.color,
      staked,
      returned,
      net,
      bets: result.bets,
    });
    this.phase.set('result');
    this.history.update(prev =>
      [{ roundId: result.roundId, number: result.number, color: result.color }, ...prev].slice(
        0,
        ROULETTE_HISTORY_LIMIT,
      ),
    );

    if (this.wheelScene && !this.use2dFallback()) {
      void this.wheelScene.settleBets(result.number, result.bets);
    }

    const resultText = this.resultMessage(result.number, result.color, net);
    this.announce(resultText);
    this.chipsChange.emit(result.chips);

    const currentSession = this.session();
    if (result.sessionStatus !== currentSession.status) {
      this.phase.set('closed');
      this.sessionChange.emit({
        ...currentSession,
        chips: result.chips,
        status: result.sessionStatus,
        closeReason:
          result.sessionStatus === 'CLOSED' && result.chips === 0
            ? 'BUSTED'
            : currentSession.closeReason,
      });
      return;
    }

    if (this.interrupted()) {
      // The outcome stays on the table until the dialog closes; then it is announced again.
      this.heldResult = resultText;
      return;
    }
    this.scheduleNextRound();
  }

  private releaseHeldResult(): void {
    const held = this.heldResult;
    if (held === null) return;
    this.heldResult = null;
    if (this.destroyed || this.phase() !== 'result') return;
    this.announce(held);
    this.scheduleNextRound();
  }

  private scheduleNextRound(): void {
    const holdMs = this.isReducedMotion() ? 800 : 2400;
    this.nextRoundTimer = setTimeout(() => {
      this.nextRoundTimer = null;
      if (this.destroyed || this.session().status !== 'ACTIVE') return;
      this.openNextRound();
    }, holdMs);
  }

  private openNextRound(): void {
    this.bets.set([]);
    this.roundOutcome.set(null);
    this.wheelScene?.clearSettledTable();
    this.phase.set('betting');
    this.windowRemaining.set(ROULETTE_WINDOW_SECONDS);
    this.countdownRef()?.restart();
    this.announce(this.i18n.t('casino.3d.roulettePlaceBets'));
  }

  private handleSpinError(failure: unknown): void {
    this.wheelScene?.cancelPreSpin();
    const slug = extractMarketSlug(failure);
    const message =
      slug === 'casino-bank-insufficient'
        ? this.i18n.t('casino.roulette.errors.bankInsufficient')
        : casinoErrorText(this.i18n, failure);

    this.notice.set({ tone: 'danger', text: message });
    this.announce(message);

    if (slug === 'casino-session-not-active') {
      this.phase.set('closed');
      return;
    }

    this.phase.set('betting');
    this.countdownRef()?.restart();
  }

  private resultMessage(number: number, color: RouletteColor, net: number): string {
    const colorText = this.colorLabel(color).toLowerCase();
    let message: string;
    if (net > 0) {
      message = this.i18n.t('casino.roulette.announcements.resultWon', {
        number,
        color: colorText,
        chips: unitAmount(this.i18n, 'chip', net),
      });
    } else if (net < 0) {
      message = this.i18n.t('casino.roulette.announcements.resultLost', {
        number,
        color: colorText,
        chips: unitAmount(this.i18n, 'chip', Math.abs(net)),
      });
    } else {
      message = this.i18n.t('casino.roulette.announcements.resultPush', {
        number,
        color: colorText,
      });
    }
    return message;
  }

  private showBlockedReason(reason: RouletteFitReason | 'maxBetsReached' | undefined): void {
    const text = this.fitReasonMessage(reason);
    this.notice.set({ tone: 'warning', text });
    this.announce(text);
  }

  private fitReasonMessage(reason: RouletteFitReason | 'maxBetsReached' | undefined): string {
    const cfg = this.config();
    switch (reason) {
      case 'typeDisabled':
        return this.i18n.t('casino.roulette.validation.typeDisabled');
      case 'invalidSelection':
        return this.i18n.t('casino.roulette.validation.invalidSelection');
      case 'belowMinBet':
        return this.i18n.t('casino.roulette.validation.belowMinBet', {
          min: unitAmount(this.i18n, 'chip', cfg.minBet),
        });
      case 'aboveTypeCap':
        return this.i18n.t('casino.roulette.validation.aboveTypeCap');
      case 'aboveSpinCap':
        return this.i18n.t('casino.roulette.validation.aboveSpinCap', {
          max: unitAmount(this.i18n, 'chip', cfg.maxBetPerSpin),
        });
      case 'insufficientChips':
        return this.i18n.t('casino.roulette.validation.insufficientChips', {
          chips: unitAmount(this.i18n, 'chip', this.session().chips),
        });
      case 'maxBetsReached':
        return this.i18n.t('casino.roulette.validation.maxBetsReached', {
          max: plainNumber(this.i18n, 50),
        });
      default:
        return this.i18n.t('casino.roulette.validation.empty');
    }
  }

  private announce(message: string): void {
    this.liveAnnouncement.set(message);
    this.announcer.announce(message);
  }

  private waitFallbackSpin(): Promise<void> {
    const ms = Math.round(
      (this.isReducedMotion() ? WHEEL_SPIN_REDUCED_DURATION_SECONDS : WHEEL_SPIN_DURATION_SECONDS) *
        1000,
    );
    return new Promise<void>(resolve => {
      this.fallbackSpinTimer = setTimeout(() => {
        this.fallbackSpinTimer = null;
        resolve();
      }, ms);
    });
  }

  private isReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private clearPendingTimers(): void {
    if (this.fallbackSpinTimer !== null) {
      clearTimeout(this.fallbackSpinTimer);
      this.fallbackSpinTimer = null;
    }
    if (this.nextRoundTimer !== null) {
      clearTimeout(this.nextRoundTimer);
      this.nextRoundTimer = null;
    }
  }

  /** Helper exposed for template tracking of spot keys if needed. */
  protected trackBet(_: number, bet: RouletteBetDraft): string {
    return spotId(bet.type, bet.selection);
  }
}
