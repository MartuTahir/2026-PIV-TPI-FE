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
} from '@angular/core';

import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinDelta,
  GenericConfirmModal,
  GenericEmptyState,
  GenericIcon,
  GenericLiveAnnouncer,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CasinoBlackjackService } from '../../data-access/casino-blackjack.service';
import {
  BlackjackAction,
  BlackjackSettledRound,
  BlackjackTable,
  CasinoSavedPlay,
  CasinoSession,
} from '../../data-access/casino-play.models';
import { plainNumber, unitAmount } from '../../data-access/casino-room-display';
import { CasinoSavedPlaysStore } from '../../data-access/casino-saved-plays.store';
import { CasinoSessionService } from '../../data-access/casino-session.service';
import { BlackjackConfig, CasinoRoom } from '../../data-access/casino.models';
import { CasinoCanvasComponent, CasinoStage } from '../../ui/casino-3d';
import { CasinoSavedPlaysComponent } from '../../ui/casino-saved-plays/casino-saved-plays.component';
import { BlackjackControlsComponent } from './blackjack-controls.component';
import {
  BLACKJACK_CAMERA_POSITION,
  BLACKJACK_CAMERA_TARGET,
  BlackjackTableScene,
} from './blackjack-scene';
import { BlackjackTable2dComponent } from './blackjack-table-2d.component';
import {
  INITIAL_BLACKJACK_STATE,
  blackjackErrorText,
  buildDealerDisplay,
  buildSeatDisplays,
  canPlaceBet,
  currentTurnSeatNo,
  findMyRoundSeat,
  findMySeat,
  findMySettledSeat,
  hasHandInPlay,
  isMyTurn,
  isSilentTurnConflict,
  mapBlackjackShortcut,
  orderLegalActions,
  reduceBlackjackTable,
  validateBlackjackBet,
} from './blackjack-table.state';

const DEFAULT_BLACKJACK_CONFIG: BlackjackConfig = {
  minBuyIn: 10,
  maxBuyIn: 100,
  maxCashOut: 200,
  minBet: 1,
  maxBet: 10,
  seats: 5,
  blackjackPayout: 'THREE_TO_TWO',
  allowDouble: true,
  allowSplit: true,
  allowInsurance: false,
  dealerHitsSoft_17: false,
  decks: 4,
  bettingWindowSeconds: 15,
};

/**
 * Student multiplayer Blackjack container:
 * - Seats the active session idempotently (`POST .../blackjack/seat`) and follows live `table`
 *   snapshots over SSE + GET (retaining highest `version`).
 * - Drives the 3D semicircular European casino table (`BlackjackTableScene`) with automatic 2D
 *   DOM fallback when WebGL is unavailable.
 * - Exposes full accessible state in DOM + `aria-live`, turn action bar with keyboard shortcuts
 *   (`H`, `S`, `D`, `P`, `I`), settlement choreography + `GenericCoinDelta`, saved-bet side panel,
 *   and leave-table confirmation when a hand is in play.
 */
@Component({
  selector: 'app-blackjack-game',
  imports: [
    BlackjackControlsComponent,
    BlackjackTable2dComponent,
    CasinoCanvasComponent,
    CasinoSavedPlaysComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCoinDelta,
    GenericConfirmModal,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    TPipe,
  ],
  templateUrl: './blackjack-game.component.html',
  styleUrl: './blackjack-game.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onWindowKeydown($event)',
  },
})
export class BlackjackGameComponent {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly blackjack = inject(CasinoBlackjackService);
  private readonly sessions = inject(CasinoSessionService);
  private readonly announcer = inject(GenericLiveAnnouncer);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly savedPlaysStore = inject(CasinoSavedPlaysStore);

  readonly courseId = input.required<string>();
  readonly room = input.required<CasinoRoom>();
  readonly session = input.required<CasinoSession>();

  readonly chipsChange = output<number>();
  readonly sessionChange = output<CasinoSession>();

  protected readonly stageOptions = {
    cameraPosition: BLACKJACK_CAMERA_POSITION,
    cameraTarget: BLACKJACK_CAMERA_TARGET,
    fov: 40,
  };

  protected readonly reducerState = signal(INITIAL_BLACKJACK_STATE);
  protected readonly table = computed(() => this.reducerState().table);
  protected readonly sitting = signal(false);
  protected readonly sitError = signal('');
  protected readonly actionError = signal('');
  protected readonly streamWarning = signal('');
  protected readonly leftTable = signal(false);
  protected readonly leaving = signal(false);
  protected readonly leaveConfirmOpen = signal(false);
  protected readonly use2dFallback = signal(false);
  protected readonly betInFlight = signal(false);
  protected readonly pendingActionVersion = signal<number | null>(null);
  protected readonly lastBetAmount = signal<number | null>(null);
  protected readonly settledBanner = signal<BlackjackSettledRound | null>(null);

  private readonly sessionRefreshReady = signal(false);
  // error-toast-exempt: background session balance sync after betting or round settlement
  private readonly sessionResource = this.sessions.session(
    () => (this.sessionRefreshReady() ? this.courseId() : undefined),
    () => this.session().sessionId,
  );

  private readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);

  protected readonly config = computed<BlackjackConfig>(() => {
    const room = this.room();
    return room.game === 'BLACKJACK' ? room.config : DEFAULT_BLACKJACK_CONFIG;
  });

  protected readonly roomClosed = computed(() => {
    const room = this.room();
    return room.openNow === false || room.status === 'PAUSED';
  });

  protected readonly betAmount = linkedSignal<number>(() => this.config().minBet);

  protected readonly mySeat = computed(() => findMySeat(this.table(), this.currentUserId()));
  protected readonly myRoundSeat = computed(() =>
    findMyRoundSeat(this.table(), this.currentUserId()),
  );
  protected readonly myPlacedBet = computed<number | null>(() => {
    const roundSeat = this.myRoundSeat();
    return roundSeat && roundSeat.bet > 0 ? roundSeat.bet : null;
  });

  protected readonly phase = computed(() => this.table()?.phase ?? 'WAITING');
  protected readonly phaseDeadline = computed(() => this.table()?.phaseDeadline ?? null);
  protected readonly turnSeatNo = computed(() => currentTurnSeatNo(this.table()));
  protected readonly isTurnMine = computed(() => isMyTurn(this.table(), this.currentUserId()));
  protected readonly currentTurnIsMe = computed(() => {
    const seatNo = this.turnSeatNo();
    return seatNo !== null && this.mySeat()?.seatNo === seatNo;
  });

  protected readonly orderedLegalActions = computed<readonly BlackjackAction[]>(() =>
    this.isTurnMine() ? orderLegalActions(this.table()?.legalActions) : [],
  );

  protected readonly actionBusy = computed(() => {
    if (this.betInFlight() || this.leaving()) return true;
    const lockedVersion = this.pendingActionVersion();
    if (lockedVersion === null) return false;
    return (this.table()?.version ?? -1) <= lockedVersion;
  });

  protected readonly canBetNow = computed(() =>
    canPlaceBet(
      this.table(),
      this.currentUserId(),
      this.roomClosed(),
      this.session().chips,
      this.config().minBet,
    ),
  );

  protected readonly hasActiveHand = computed(() =>
    hasHandInPlay(this.table(), this.currentUserId()),
  );

  protected readonly canSaveCurrentBet = computed(() => {
    const cfg = this.config();
    const amount = this.betAmount();
    return Number.isInteger(amount) && amount >= cfg.minBet && amount <= cfg.maxBet;
  });

  protected readonly settledPreview = computed<BlackjackSettledRound | null>(() => {
    if (this.phase() === 'PLAYING') return null;
    return this.settledBanner() ?? this.table()?.lastRound ?? null;
  });

  protected readonly mySettledSeat = computed(() =>
    findMySettledSeat(this.settledBanner(), this.currentUserId()),
  );

  protected readonly dealerDisplay = computed(() =>
    buildDealerDisplay(this.table(), this.settledPreview()),
  );

  protected readonly seatDisplays = computed(() =>
    buildSeatDisplays(
      this.table(),
      this.config().seats,
      this.currentUserId(),
      this.settledPreview(),
    ),
  );

  protected readonly payoutLine = computed(() => {
    this.i18n.lang();
    return this.config().blackjackPayout === 'SIX_TO_FIVE'
      ? this.i18n.t('casino.3d.blackjackPayoutSixToFive')
      : this.i18n.t('casino.3d.blackjackPayoutThreeToTwo');
  });

  protected readonly dealerRuleLine = computed(() => {
    this.i18n.lang();
    return this.config().dealerHitsSoft_17
      ? this.i18n.t('casino.3d.blackjackDealerRuleHitSoft17')
      : this.i18n.t('casino.3d.blackjackDealerRuleStand17');
  });

  protected readonly insuranceLine = computed(() => {
    this.i18n.lang();
    return this.config().allowInsurance ? this.i18n.t('casino.3d.blackjackInsurance') : '';
  });

  private boundKey = '';
  private lastExpiredDeadlineKey = '';
  private streamedTableId: number | null = null;
  private streamSub: Subscription | null = null;
  private sitSub: Subscription | null = null;
  private scene: BlackjackTableScene | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopStream();
      this.sitSub?.unsubscribe();
      this.sitSub = null;
      this.scene?.dispose();
      this.scene = null;
    });

    // Binds saved plays store and sits the student's session whenever courseId/sessionId changes.
    effect(() => {
      const course = this.courseId();
      const sessionId = this.session().sessionId;
      const key = `${course}:${sessionId}`;
      if (this.boundKey === key) return;
      this.boundKey = key;
      untracked(() => {
        this.savedPlaysStore.bind(course, 'BLACKJACK');
        this.leftTable.set(false);
        this.sitAtTable();
      });
    });

    // Syncs refreshed session balance/status back up to the play page (including BUSTED close).
    effect(() => {
      const latest = valueOr(this.sessionResource, undefined);
      if (!latest) return;
      untracked(() => {
        const current = this.session();
        if (latest.sessionId !== current.sessionId) return;
        if (latest.status !== current.status || latest.closeReason !== current.closeReason) {
          this.sessionChange.emit(latest);
        } else if (latest.chips !== current.chips) {
          this.chipsChange.emit(latest.chips);
        }
      });
    });
  }

  protected onStageReady(stage: CasinoStage): void {
    this.scene?.dispose();
    this.scene = new BlackjackTableScene(stage, this.config().seats, {
      payoutLine: this.payoutLine(),
      dealerRuleLine: this.dealerRuleLine(),
      insuranceLine: this.insuranceLine() || undefined,
    });
    const current = this.table();
    if (current) {
      this.scene.syncTable(current, this.mySeat()?.seatNo ?? null);
    }
  }

  protected onWebGlUnavailable(): void {
    this.use2dFallback.set(true);
    this.scene?.dispose();
    this.scene = null;
  }

  protected sitAtTable(): void {
    if (this.sitting()) return;
    this.sitSub?.unsubscribe();
    this.stopStream();
    this.sitting.set(true);
    this.sitError.set('');
    this.actionError.set('');
    this.streamWarning.set('');
    this.leftTable.set(false);
    this.reducerState.set(INITIAL_BLACKJACK_STATE);
    this.settledBanner.set(null);

    this.sitSub = this.blackjack.sit(this.courseId(), this.session().sessionId).subscribe({
      next: table => {
        this.sitting.set(false);
        this.applyIncomingTable(table);
        this.startStream(table.tableId);
      },
      error: (failure: unknown) => {
        this.sitting.set(false);
        this.sitError.set(blackjackErrorText(this.i18n, failure));
      },
    });
  }

  protected onBetAmountChange(amount: number): void {
    this.actionError.set('');
    this.betAmount.set(amount);
  }

  protected onPlaceBet(amount: number): void {
    if (!this.canBetNow() || this.actionBusy()) return;
    const check = validateBlackjackBet(amount, this.config(), this.session().chips);
    if (!check.ok) {
      this.setBetValidationError(check.reason);
      return;
    }

    this.actionError.set('');
    this.betInFlight.set(true);
    this.lastBetAmount.set(amount);

    this.blackjack.bet(this.courseId(), this.session().sessionId, amount).subscribe({
      next: table => {
        this.betInFlight.set(false);
        this.applyIncomingTable(table);
        this.refreshSession();
      },
      error: (failure: unknown) => {
        this.betInFlight.set(false);
        this.actionError.set(blackjackErrorText(this.i18n, failure));
      },
    });
  }

  protected onRepeatBet(): void {
    const previous = this.lastBetAmount();
    if (!previous) return;
    this.betAmount.set(previous);
    this.onPlaceBet(previous);
  }

  protected onTakeAction(action: BlackjackAction): void {
    const current = this.table();
    if (!current || !this.isTurnMine() || this.actionBusy()) return;
    if (!current.legalActions.includes(action)) return;

    this.actionError.set('');
    const sentVersion = current.version;
    this.pendingActionVersion.set(sentVersion);

    this.blackjack.act(this.courseId(), this.session().sessionId, action, sentVersion).subscribe({
      next: table => {
        this.applyIncomingTable(table);
        if (action === 'DOUBLE' || action === 'SPLIT' || action === 'INSURANCE') {
          this.refreshSession();
        }
      },
      error: (failure: unknown) => {
        this.pendingActionVersion.set(null);
        if (isSilentTurnConflict(failure)) {
          this.refetchTableQuietly();
          return;
        }
        this.actionError.set(blackjackErrorText(this.i18n, failure));
      },
    });
  }

  protected onDeadlineExpired(): void {
    const current = this.table();
    if (!current?.phaseDeadline) return;
    const key = `${current.version}:${current.phaseDeadline}`;
    if (this.lastExpiredDeadlineKey === key) return;
    this.lastExpiredDeadlineKey = key;
    this.refetchTableQuietly();
  }

  protected onSavePlay(name: string): void {
    if (!this.canSaveCurrentBet()) return;
    this.savedPlaysStore.save(name, { bet: this.betAmount() });
  }

  protected onApplySavedPlay(play: CasinoSavedPlay): void {
    if (play.game !== 'BLACKJACK') return;
    const bet = play.payload.bet;

    if (!this.canBetNow()) {
      this.actionError.set(this.i18n.t('casino.blackjack.savedPlays.cannotApplyNow'));
      return;
    }

    const check = validateBlackjackBet(bet, this.config(), this.session().chips);
    if (!check.ok) {
      this.setBetValidationError(check.reason);
      return;
    }

    this.betAmount.set(bet);
    this.onPlaceBet(bet);
  }

  protected onRenameSavedPlay(event: { id: number; name: string }): void {
    this.savedPlaysStore.rename(event.id, event.name);
  }

  protected onRemoveSavedPlay(playId: number): void {
    this.savedPlaysStore.remove(playId);
  }

  protected onRequestLeave(): void {
    if (this.leaving()) return;
    if (this.hasActiveHand()) {
      this.leaveConfirmOpen.set(true);
      return;
    }
    this.executeLeave();
  }

  protected cancelLeave(): void {
    this.leaveConfirmOpen.set(false);
  }

  protected confirmLeave(): void {
    this.leaveConfirmOpen.set(false);
    this.executeLeave();
  }

  protected onWindowKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.leaveConfirmOpen() || !this.isTurnMine() || this.actionBusy()) return;
    if (isEditableTarget(event.target)) return;

    const action = mapBlackjackShortcut(event.key, this.orderedLegalActions());
    if (!action) return;
    event.preventDefault();
    this.onTakeAction(action);
  }

  protected refetchTableManually(): void {
    const tableId = this.table()?.tableId;
    if (!tableId) {
      this.sitAtTable();
      return;
    }
    this.streamWarning.set('');
    this.blackjack.table(this.courseId(), tableId).subscribe({
      next: table => {
        this.applyIncomingTable(table);
        this.startStream(table.tableId);
      },
      error: (failure: unknown) => {
        this.actionError.set(blackjackErrorText(this.i18n, failure));
      },
    });
  }

  private executeLeave(): void {
    this.leaving.set(true);
    this.actionError.set('');

    this.blackjack.leave(this.courseId(), this.session().sessionId).subscribe({
      next: table => {
        this.leaving.set(false);
        this.applyIncomingTable(table);
        const stillSeated = findMySeat(table, this.currentUserId());
        if (!stillSeated) {
          this.stopStream();
          this.leftTable.set(true);
          this.announcer.announce(this.i18n.t('casino.blackjack.leave.leftAnnounced'));
        } else {
          this.announcer.announce(this.i18n.t('casino.blackjack.leave.leavingAnnounced'));
        }
      },
      error: (failure: unknown) => {
        this.leaving.set(false);
        this.actionError.set(blackjackErrorText(this.i18n, failure));
      },
    });
  }

  private startStream(tableId: number): void {
    if (this.streamedTableId === tableId && this.streamSub) return;
    this.stopStream();
    this.streamedTableId = tableId;
    this.streamWarning.set('');

    this.streamSub = this.blackjack.stream(this.courseId(), tableId).subscribe({
      next: table => {
        this.streamWarning.set('');
        this.applyIncomingTable(table);
      },
      error: () => {
        this.streamSub = null;
        this.streamedTableId = null;
        this.streamWarning.set(this.i18n.t('casino.blackjack.streamDisconnected'));
      },
      complete: () => {
        this.streamSub = null;
        this.streamedTableId = null;
      },
    });
  }

  private stopStream(): void {
    if (this.streamSub) {
      this.streamSub.unsubscribe();
      this.streamSub = null;
    }
    this.streamedTableId = null;
  }

  private refetchTableQuietly(): void {
    const tableId = this.table()?.tableId;
    if (!tableId) return;
    // error-toast-exempt: silent resync after version conflict or timer expiry; stream remains active
    this.blackjack.table(this.courseId(), tableId).subscribe({
      next: table => this.applyIncomingTable(table),
      error: () => undefined,
    });
  }

  private applyIncomingTable(incoming: BlackjackTable): void {
    const prevState = this.reducerState();
    const nextState = reduceBlackjackTable(prevState, incoming);
    if (nextState.table === prevState.table) return;

    this.reducerState.set(nextState);
    const current = nextState.table;
    if (!current) return;

    const lockedVersion = this.pendingActionVersion();
    if (lockedVersion !== null && current.version > lockedVersion) {
      this.pendingActionVersion.set(null);
    }

    const mySeat = findMySeat(current, this.currentUserId());
    if (prevState.table && !mySeat && !this.leftTable()) {
      // Seat was released after the round ended (e.g. `leaving: true` or busted)
      this.stopStream();
      this.leftTable.set(true);
    }

    if (nextState.newlySettled) {
      this.handleNewSettlement(nextState.newlySettled, mySeat?.seatNo ?? null);
      return;
    }

    if (current.phase === 'PLAYING') {
      this.settledBanner.set(null);
    }

    this.scene?.syncTable(current, mySeat?.seatNo ?? null);

    // Announce when the turn moves to the current student
    const wasMyTurn = isMyTurn(prevState.table, this.currentUserId());
    const nowMyTurn = isMyTurn(current, this.currentUserId());
    if (!wasMyTurn && nowMyTurn) {
      this.announcer.announce(this.i18n.t('casino.blackjack.turn.yourTurnAnnounced'));
    }
  }

  private handleNewSettlement(settled: BlackjackSettledRound, mySeatNo: number | null): void {
    this.settledBanner.set(settled);
    void this.scene?.playSettlement(settled, mySeatNo);

    const mine = findMySettledSeat(settled, this.currentUserId());
    if (mine) {
      const outcomeLabels = mine.hands
        .map(hand =>
          hand.outcome ? this.i18n.t(`casino.blackjack.outcome.${hand.outcome.toLowerCase()}`) : '',
        )
        .filter(Boolean)
        .join(', ');
      const netText =
        mine.net > 0
          ? `+${unitAmount(this.i18n, 'chip', mine.net)}`
          : mine.net < 0
            ? `-${unitAmount(this.i18n, 'chip', Math.abs(mine.net))}`
            : unitAmount(this.i18n, 'chip', 0);

      this.announcer.announce(
        this.i18n.t('casino.blackjack.settlement.announced', {
          dealerTotal: settled.dealerTotal,
          outcomes: outcomeLabels,
          net: netText,
        }),
      );
      this.refreshSession();
    } else {
      this.announcer.announce(
        this.i18n.t('casino.blackjack.settlement.tableAnnounced', {
          dealerTotal: settled.dealerTotal,
        }),
      );
    }
  }

  private refreshSession(): void {
    if (!this.sessionRefreshReady()) {
      this.sessionRefreshReady.set(true);
    } else {
      this.sessionResource.reload();
    }
  }

  private setBetValidationError(reason?: string): void {
    if (!reason) return;
    this.actionError.set(
      this.i18n.t(`casino.blackjack.bet.validation.${reason}`, {
        min: plainNumber(this.i18n, this.config().minBet),
        max: plainNumber(this.i18n, this.config().maxBet),
      }),
    );
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
