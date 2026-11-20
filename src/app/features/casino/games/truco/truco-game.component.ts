import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { Subscription, take } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericCopyButton,
  GenericCountdownTimer,
  GenericDataList,
  GenericIcon,
  GenericInput,
  GenericLiveAnnouncer,
  GenericQrCode,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { extractMarketSlug } from '../../../marketplace/data-access/market-api-error';
import { casinoErrorText, isVersionConflict } from '../../data-access/casino-errors';
import { CasinoSession, TrucoActionType, TrucoTable } from '../../data-access/casino-play.models';
import { coinAmount, enumKey, unitAmount } from '../../data-access/casino-room-display';
import { CasinoSessionService } from '../../data-access/casino-session.service';
import { CasinoTrucoService } from '../../data-access/casino-truco.service';
import { CasinoRoom, TrucoConfig } from '../../data-access/casino.models';
import { CasinoCanvasComponent, CasinoStage } from '../../ui/casino-3d';
import {
  RelativeSeatInfo,
  TRUCO_INVITE_CODE_LENGTH,
  TrucoTableState,
  cardsRemainingForSeat,
  computeTrucoPotDisplay,
  groupLegalActions,
  groupTricks,
  initialTrucoTableState,
  myTeamOf,
  normalizeInviteCode,
  reduceTrucoTable,
  relativeSeatPositions,
  spanishCardParts,
  teamScoresForViewer,
  trucoActionLabelKey,
  trucoCallBubbleKey,
  trucoSeatCount,
  validateInviteCode,
} from './truco-logic';
import { TrucoSceneController } from './truco-scene';
import { TrucoScoreboardComponent } from './ui/truco-scoreboard/truco-scoreboard.component';
import { TrucoTable2dComponent } from './ui/truco-table-2d/truco-table-2d.component';

type TrucoScreenMode = 'checking' | 'join' | 'waiting' | 'playing' | 'finished';

const DEFAULT_TRUCO_CONFIG: TrucoConfig = {
  mode: 'ONE_VS_ONE',
  points: 15,
  withFlor: false,
  stake: 10,
  commissionPercent: 0,
  waitSeconds: 300,
  disconnectToleranceSeconds: 120,
};

/**
 * Student multiplayer Truco container (`app-truco-game`).
 *
 * Manages the full lifecycle of a Truco table inside an active casino session:
 * 1. Checking whether the session is already seated (seamless reload resume).
 * 2. Join screen: quick match ("Buscar mesa"), join by 8-char invite code (`?code=` prefill),
 *    and optional team preference (Equipo 1 = odd seats / Equipo 2 = even seats).
 * 3. Waiting room (`WAITING`): live SSE seat updates, copyable invite code + QR of the play URL,
 *    countdown to `phaseDeadline`, room badges, and "Salir de la mesa".
 * 4. Active 3D table (`PLAYING`, with 2D DOM fallback): Spanish 40-card fan, trick rows, mano chip,
 *    pending-call speech bubbles, grouped legal action bar, matchstick anotador, optimistic version
 *    locking with silent 409 refetch, Mazo & Abandonar confirmation modals, and `aria-live` updates.
 * 5. End screen (`finished`): winner celebration, display pot math, and session refresh.
 */
@Component({
  selector: 'app-truco-game',
  imports: [
    CasinoCanvasComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericCopyButton,
    GenericCountdownTimer,
    GenericDataList,
    GenericIcon,
    GenericInput,
    GenericQrCode,
    GenericSegmented,
    GenericSpinner,
    GenericTitle,
    TPipe,
    TrucoScoreboardComponent,
    TrucoTable2dComponent,
  ],
  templateUrl: './truco-game.component.html',
  styleUrl: './truco-game.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
})
export class TrucoGameComponent {
  private readonly truco = inject(CasinoTrucoService);
  private readonly sessions = inject(CasinoSessionService);
  private readonly i18n = inject(I18nPort);
  private readonly announcer = inject(GenericLiveAnnouncer);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  readonly room = input.required<CasinoRoom>();
  readonly session = input.required<CasinoSession>();

  readonly chipsChange = output<number>();
  readonly sessionChange = output<CasinoSession>();

  protected readonly inviteCodeMaxLength = TRUCO_INVITE_CODE_LENGTH;

  /** Join form state (prefilled from `?code=` query param when present). */
  protected readonly inviteCode = signal(
    normalizeInviteCode(this.route.snapshot.queryParamMap.get('code') ?? ''),
  );
  protected readonly inviteCodeTouched = signal(false);
  protected readonly teamChoice = signal<'any' | '0' | '1'>('any');

  /** Monotonic table reducer state + lifecycle flags. */
  private readonly tableState = signal<TrucoTableState>(initialTrucoTableState());
  protected readonly checkingSeat = signal(true);
  protected readonly sitting = signal(false);
  protected readonly leaving = signal(false);
  protected readonly abandoning = signal(false);
  protected readonly acting = signal(false);
  private readonly lockedVersion = signal<number | null>(null);
  protected readonly actionError = signal('');
  protected readonly streamNotice = signal('');

  /** Confirmation modals. */
  protected readonly confirmMazoOpen = signal(false);
  protected readonly confirmAbandonOpen = signal(false);

  /** 3D WebGL fallback flag. */
  protected readonly use2dFallback = signal(false);

  /** Refreshed session captured once the match finishes. */
  protected readonly refreshedSession = signal<CasinoSession | null>(null);
  protected readonly refreshingSession = signal(false);
  private refreshedForTableId: number | null = null;
  private boundKey = '';

  /** Last announced markers to avoid duplicate live announcements. */
  private lastAnnouncedKey = '';
  private lastSeatCountAnnounced = -1;

  private streamSub: Subscription | null = null;
  private tableCheckSub: Subscription | null = null;
  private sessionRefreshSub: Subscription | null = null;
  private sceneController: TrucoSceneController | null = null;

  protected readonly config = computed<TrucoConfig>(() => {
    const room = this.room();
    return room.game === 'TRUCO' ? room.config : DEFAULT_TRUCO_CONFIG;
  });

  protected readonly seatCount = computed<2 | 4 | 6>(() => trucoSeatCount(this.config().mode));
  protected readonly modeKey = computed(() => enumKey(this.config().mode));
  protected readonly table = computed<TrucoTable | null>(() => this.tableState().table);
  protected readonly match = computed(() => this.table()?.match ?? null);

  protected readonly screenMode = computed<TrucoScreenMode>(() => {
    if (this.checkingSeat()) return 'checking';
    const current = this.table();
    if (!current) return 'join';
    if (current.match?.finished) return 'finished';
    return current.phase === 'WAITING' ? 'waiting' : 'playing';
  });

  protected readonly myTeam = computed<0 | 1 | null>(() => myTeamOf(this.table()));

  protected readonly relativeSeats = computed<readonly RelativeSeatInfo[]>(() => {
    const current = this.table();
    if (!current) return [];
    return relativeSeatPositions(this.seatCount(), current.mySeat, current.seats);
  });

  protected readonly groupedActions = computed(() =>
    groupLegalActions(this.match()?.legalActions ?? []),
  );

  protected readonly actionLocked = computed(() => {
    if (this.acting() || this.abandoning()) return true;
    const locked = this.lockedVersion();
    const version = this.table()?.version;
    return locked !== null && version !== undefined && version === locked;
  });

  protected readonly isMyTurn = computed(() => {
    const current = this.table();
    const match = current?.match;
    if (!current || !match || match.finished || current.mySeat === null) return false;
    return match.currentSeat === current.mySeat;
  });

  protected readonly scores = computed(() => {
    const match = this.match();
    const team = this.myTeam() ?? 0;
    return teamScoresForViewer(match?.score ?? [0, 0], team);
  });

  protected readonly tricks = computed(() =>
    groupTricks(this.match()?.tableCards ?? [], this.seatCount()),
  );

  protected readonly myCardViews = computed(() => {
    this.i18n.lang();
    return (this.match()?.myCards ?? []).map((code, index) => {
      const parts = spanishCardParts(code);
      const suitName = parts ? this.i18n.t(parts.suitKey) : '';
      return {
        code,
        shortcut: index + 1,
        number: parts?.number ?? code,
        suit: parts?.suit ?? 'E',
        suitName,
        accessibleName: parts
          ? this.i18n.t('casino.truco.cardLabel', { number: parts.number, suit: suitName })
          : code,
      };
    });
  });

  protected readonly teamOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'any', label: this.i18n.t('casino.truco.join.teamAny') },
      { value: '0', label: this.i18n.t('casino.truco.join.teamOne') },
      { value: '1', label: this.i18n.t('casino.truco.join.teamTwo') },
    ];
  });

  protected readonly inviteCodeValidation = computed(() => validateInviteCode(this.inviteCode()));

  protected readonly inviteCodeError = computed(() => {
    this.i18n.lang();
    if (!this.inviteCodeTouched()) return '';
    switch (this.inviteCodeValidation()) {
      case 'invalidChars':
        return this.i18n.t('casino.truco.join.codeInvalidChars');
      case 'tooShort':
        return this.i18n.t('casino.truco.join.codeTooShort', { length: TRUCO_INVITE_CODE_LENGTH });
      default:
        return '';
    }
  });

  protected readonly inviteShareUrl = computed(() => {
    const code = this.table()?.inviteCode;
    if (!code) return '';
    const win = this.document.defaultView;
    if (!win) return `?code=${encodeURIComponent(code)}`;
    const url = new URL(win.location.href);
    url.searchParams.set('code', code);
    return url.toString();
  });

  protected readonly pendingCallOverlay = computed(() => {
    this.i18n.lang();
    const call = this.match()?.pendingCall;
    if (!call) return null;
    const seat = this.relativeSeats().find(s => s.seatNo === call.seatNo);
    const callerName =
      call.seatNo === this.table()?.mySeat
        ? this.i18n.t('casino.truco.seats.you')
        : this.i18n.t('casino.truco.seats.player', { seat: call.seatNo });
    return {
      seatNo: call.seatNo,
      slot: seat?.slot ?? 'top',
      callerName,
      phrase: this.i18n.t(trucoCallBubbleKey(call.type)),
    };
  });

  protected readonly envidoBannerText = computed(() => {
    this.i18n.lang();
    const result = this.match()?.envidoResult;
    if (!result) return '';
    if (result.seatNo === this.table()?.mySeat) {
      return this.i18n.t('casino.truco.envidoWonByYou', { points: result.points });
    }
    return this.i18n.t('casino.truco.envidoWonByPlayer', {
      seat: result.seatNo,
      points: result.points,
    });
  });

  protected readonly manoDisplayName = computed(() => {
    this.i18n.lang();
    const mano = this.match()?.manoSeat;
    if (!mano) return '';
    return mano === this.table()?.mySeat
      ? this.i18n.t('casino.truco.seats.you')
      : this.i18n.t('casino.truco.seats.player', { seat: mano });
  });

  protected readonly turnDisplayText = computed(() => {
    this.i18n.lang();
    const match = this.match();
    if (!match || match.finished || match.currentSeat === null) return '';
    if (match.currentSeat === this.table()?.mySeat) {
      return this.i18n.t('casino.truco.status.yourTurn');
    }
    return this.i18n.t('casino.truco.status.otherTurn', { seat: match.currentSeat });
  });

  protected readonly didWeWin = computed(() => {
    const match = this.match();
    const team = this.myTeam();
    if (!match?.finished || match.winnerTeam === null || team === null) return false;
    return match.winnerTeam === team;
  });

  protected readonly potDisplay = computed(() =>
    computeTrucoPotDisplay(
      this.config().stake,
      this.config().mode,
      this.config().commissionPercent,
    ),
  );

  protected readonly finishFacts = computed(() => {
    this.i18n.lang();
    const pot = this.potDisplay();
    const items = [
      {
        label: this.i18n.t('casino.truco.end.finalScore'),
        value: `${this.scores().us} – ${this.scores().them}`,
      },
      {
        label: this.i18n.t('casino.truco.end.potLabel'),
        value: coinAmount(this.i18n, pot.netPot),
      },
      {
        label: this.i18n.t('casino.truco.end.perWinnerLabel'),
        value: this.didWeWin()
          ? `+${unitAmount(this.i18n, 'chip', pot.perWinnerGain)}`
          : unitAmount(this.i18n, 'chip', 0),
      },
    ];
    if (pot.commission > 0) {
      items.push({
        label: this.i18n.t('casino.truco.end.commissionLabel'),
        value: coinAmount(this.i18n, pot.commission),
      });
    }
    return items;
  });

  protected readonly stakeChipsLabel = computed(() => {
    this.i18n.lang();
    return unitAmount(this.i18n, 'chip', this.config().stake);
  });

  protected readonly confettiChips = [0, 1, 2, 3, 4, 5, 6, 7];

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopStream();
      this.tableCheckSub?.unsubscribe();
      this.sessionRefreshSub?.unsubscribe();
      this.disposeScene();
    });

    // Check whether this active session is already seated at a Truco table (supports reloads).
    // Keyed by ids: chip updates re-emit `session` and must not re-check the seat.
    effect(() => {
      const courseId = this.courseId();
      const sessionId = this.session().sessionId;
      const key = `${courseId}:${sessionId}`;
      if (this.boundKey === key) return;
      this.boundKey = key;
      untracked(() => this.checkExistingSeat(courseId, sessionId));
    });

    // Keep the 3D scene synchronized whenever table, seatCount, or interactivity changes.
    effect(() => {
      const current = this.table();
      const seatCount = this.seatCount();
      const canPlay = this.groupedActions().canPlayCard;
      const busy = this.actionLocked();
      const team = this.myTeam();
      if (!current || !this.sceneController) return;
      this.sceneController.sync({
        table: current,
        seatCount,
        canPlayCard: canPlay,
        busy,
        myTeam: team,
      });
    });

    // Refresh session once when the match ends so chips & settlement reflect immediately.
    effect(() => {
      const current = this.table();
      const finished = current?.match?.finished === true;
      if (!current || !finished || this.refreshedForTableId === current.tableId) return;
      untracked(() => {
        this.refreshedForTableId = current.tableId;
        this.refreshSessionAfterMatch();
      });
    });
  }

  protected onStageReady(stage: CasinoStage): void {
    this.disposeScene();
    this.sceneController = new TrucoSceneController(stage, {
      seatCount: this.seatCount(),
      stake: this.config().stake,
      onCardClick: (code): void => this.playCard(code),
    });
    const current = this.table();
    if (current) {
      this.sceneController.sync({
        table: current,
        seatCount: this.seatCount(),
        canPlayCard: this.groupedActions().canPlayCard,
        busy: this.actionLocked(),
        myTeam: this.myTeam(),
      });
    }
  }

  protected onWebGlUnavailable(): void {
    this.disposeScene();
    this.use2dFallback.set(true);
  }

  protected onInviteCodeChange(raw: string): void {
    this.inviteCode.set(normalizeInviteCode(raw));
  }

  protected onTeamChange(value: string): void {
    if (value === '0' || value === '1' || value === 'any') {
      this.teamChoice.set(value);
    }
  }

  protected findOpenTable(): void {
    if (this.sitting()) return;
    this.sitAtTable(undefined);
  }

  protected joinWithCode(): void {
    if (this.sitting()) return;
    this.inviteCodeTouched.set(true);
    if (this.inviteCodeValidation() !== 'valid') return;
    this.sitAtTable(this.inviteCode());
  }

  protected leaveWaitingTable(): void {
    if (this.leaving()) return;
    this.leaving.set(true);
    this.actionError.set('');

    this.truco.leave(this.courseId(), this.session().sessionId).subscribe({
      next: () => {
        this.leaving.set(false);
        this.stopStream();
        this.tableState.set(initialTrucoTableState());
        this.lockedVersion.set(null);
        this.announcer.announce(this.i18n.t('casino.truco.waiting.leftAnnounced'));
      },
      error: (failure: unknown) => {
        this.leaving.set(false);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  protected onWaitingDeadlineExpired(): void {
    // Re-check table status: if the server closed the expired waiting table, refresh the session.
    this.refetchTable(true);
  }

  protected onTurnDeadlineExpired(): void {
    // Server clock plays for timed-out players; refetch gently in case SSE lags.
    this.refetchTable(false);
  }

  protected playCard(cardCode: string): void {
    if (!this.groupedActions().canPlayCard || this.actionLocked()) return;
    this.sendAction('PLAY_CARD', cardCode);
  }

  protected onActionClick(action: TrucoActionType): void {
    if (this.actionLocked()) return;
    if (action === 'MAZO') {
      this.confirmMazoOpen.set(true);
      return;
    }
    this.sendAction(action);
  }

  protected confirmMazo(): void {
    this.confirmMazoOpen.set(false);
    this.sendAction('MAZO');
  }

  protected cancelMazo(): void {
    this.confirmMazoOpen.set(false);
  }

  protected askAbandon(): void {
    if (this.abandoning()) return;
    this.confirmAbandonOpen.set(true);
  }

  protected cancelAbandon(): void {
    this.confirmAbandonOpen.set(false);
  }

  protected confirmAbandon(): void {
    if (this.abandoning()) return;
    this.confirmAbandonOpen.set(false);
    this.abandoning.set(true);
    this.actionError.set('');

    this.truco.abandon(this.courseId(), this.session().sessionId).subscribe({
      next: updated => {
        this.abandoning.set(false);
        this.applyIncomingTable(updated, true);
      },
      error: (failure: unknown) => {
        this.abandoning.set(false);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  protected proceedToSessionSummary(): void {
    const latest = this.refreshedSession();
    if (latest) {
      this.sessionChange.emit(latest);
      return;
    }
    this.refreshSessionAfterMatch(true);
  }

  protected onCardButtonHover(cardCode: string | null): void {
    this.sceneController?.setExternalHover(cardCode);
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (this.screenMode() !== 'playing') return;
    if (this.confirmMazoOpen() || this.confirmAbandonOpen()) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (this.isTypingTarget(event.target)) return;

    const index = event.key === '1' ? 0 : event.key === '2' ? 1 : event.key === '3' ? 2 : -1;
    if (index < 0) return;

    const cards = this.match()?.myCards ?? [];
    const targetCard = cards[index];
    if (!targetCard || !this.groupedActions().canPlayCard || this.actionLocked()) return;

    event.preventDefault();
    this.playCard(targetCard);
  }

  protected actionLabelKey(action: TrucoActionType): string {
    return trucoActionLabelKey(action);
  }

  protected actionVariant(
    action: TrucoActionType,
  ): 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' {
    switch (action) {
      case 'QUIERO':
        return 'success';
      case 'NO_QUIERO':
        return 'danger';
      case 'TRUCO':
      case 'RETRUCO':
      case 'VALE_CUATRO':
        return 'primary';
      case 'FLOR':
        return 'gold';
      case 'MAZO':
        return 'ghost';
      default:
        return 'secondary';
    }
  }

  protected seatDisplayName(seat: RelativeSeatInfo): string {
    this.i18n.lang();
    if (!seat.occupied) return this.i18n.t('casino.truco.seats.empty');
    if (seat.isMe) return this.i18n.t('casino.truco.seats.you');
    return this.i18n.t('casino.truco.seats.player', { seat: seat.seatNo });
  }

  protected seatCardsLeft(seatNo: number): number {
    return cardsRemainingForSeat(seatNo, this.match()?.tableCards ?? []);
  }

  protected trickCardSummary(code: string): string {
    this.i18n.lang();
    const parts = spanishCardParts(code);
    if (!parts) return code;
    return this.i18n.t('casino.truco.cardLabel', {
      number: parts.number,
      suit: this.i18n.t(parts.suitKey),
    });
  }

  protected seatShortName(seatNo: number): string {
    this.i18n.lang();
    if (seatNo === this.table()?.mySeat) return this.i18n.t('casino.truco.seats.you');
    return this.i18n.t('casino.truco.seats.player', { seat: seatNo });
  }

  protected suitSymbol(suit: string): string {
    switch (suit) {
      case 'E':
        return '⚔';
      case 'B':
        return '♣';
      case 'O':
        return '◉';
      case 'C':
        return '🏆';
      default:
        return suit;
    }
  }

  private sitAtTable(inviteCode: string | undefined): void {
    const selectedTeam = this.teamChoice();
    const team = selectedTeam === '0' ? 0 : selectedTeam === '1' ? 1 : undefined;

    this.sitting.set(true);
    this.actionError.set('');
    this.streamNotice.set('');

    this.truco.sit(this.courseId(), this.session().sessionId, { inviteCode, team }).subscribe({
      next: table => {
        this.sitting.set(false);
        this.applyIncomingTable(table, true);
        if (!table.match?.finished) {
          this.openStream();
        }
      },
      error: (failure: unknown) => {
        this.sitting.set(false);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  private checkExistingSeat(courseId: string, sessionId: number): void {
    this.tableCheckSub?.unsubscribe();
    this.stopStream();
    this.checkingSeat.set(true);
    this.actionError.set('');
    this.tableState.set(initialTrucoTableState());
    this.refreshedSession.set(null);
    this.refreshedForTableId = null;

    this.tableCheckSub = this.truco.table(courseId, sessionId).subscribe({
      next: table => {
        this.checkingSeat.set(false);
        this.applyIncomingTable(table, true);
        if (!table.match?.finished && table.seats.length > 0) {
          this.openStream();
        }
      },
      error: (failure: unknown) => {
        this.checkingSeat.set(false);
        const status = httpStatusOf(failure);
        const slug = extractMarketSlug(failure);
        if (status === 404 || slug === 'casino-table-not-found') {
          // Session is active and simply not seated yet: show join screen quietly.
          return;
        }
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  private openStream(): void {
    this.stopStream();
    this.streamNotice.set('');

    this.streamSub = this.truco.stream(this.courseId(), this.session().sessionId).subscribe({
      next: incoming => {
        this.streamNotice.set('');
        this.applyIncomingTable(incoming, false);
        if (incoming.phase === 'WAITING' && incoming.seats.length === 0) {
          // Waiting table expired and server closed/refunded the session.
          this.stopStream();
          this.refreshSessionAfterMatch(true);
        }
      },
      error: () => {
        this.streamNotice.set(this.i18n.t('casino.truco.streamReconnecting'));
        this.refetchTable(false);
      },
    });
  }

  private stopStream(): void {
    if (this.streamSub) {
      this.streamSub.unsubscribe();
      this.streamSub = null;
    }
  }

  private sendAction(action: TrucoActionType, card?: string): void {
    const current = this.table();
    if (!current || this.actionLocked()) return;

    this.acting.set(true);
    this.lockedVersion.set(current.version);
    this.actionError.set('');

    this.truco
      .act(this.courseId(), this.session().sessionId, {
        action,
        card,
        version: current.version,
      })
      .subscribe({
        next: updated => {
          this.acting.set(false);
          this.applyIncomingTable(updated, false);
        },
        error: (failure: unknown) => {
          this.acting.set(false);
          this.lockedVersion.set(null);
          if (isVersionConflict(failure)) {
            this.refetchTable(false);
            return;
          }
          this.actionError.set(casinoErrorText(this.i18n, failure));
        },
      });
  }

  private refetchTable(handleWaitingExpiry: boolean): void {
    this.truco.table(this.courseId(), this.session().sessionId).subscribe({
      next: latest => {
        this.applyIncomingTable(latest, true);
        if (handleWaitingExpiry && latest.phase === 'WAITING' && latest.seats.length === 0) {
          this.stopStream();
          this.refreshSessionAfterMatch(true);
        }
      },
      error: (failure: unknown) => {
        const status = httpStatusOf(failure);
        const slug = extractMarketSlug(failure);
        if (handleWaitingExpiry && (status === 404 || slug === 'casino-table-not-found')) {
          this.stopStream();
          this.refreshSessionAfterMatch(true);
          return;
        }
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  private refreshSessionAfterMatch(emitSessionImmediately = false): void {
    this.sessionRefreshSub?.unsubscribe();
    this.refreshingSession.set(true);

    this.sessionRefreshSub = this.sessions
      .waitUntilSettled(this.courseId(), this.session().sessionId)
      .pipe(take(1))
      .subscribe({
        next: refreshed => {
          this.refreshingSession.set(false);
          this.refreshedSession.set(refreshed);
          this.chipsChange.emit(refreshed.chips);
          if (emitSessionImmediately) {
            this.sessionChange.emit(refreshed);
          }
        },
        error: (failure: unknown) => {
          this.refreshingSession.set(false);
          this.actionError.set(casinoErrorText(this.i18n, failure));
        },
      });
  }

  private applyIncomingTable(incoming: TrucoTable, force: boolean): void {
    const previous = this.table();
    const nextState = reduceTrucoTable(this.tableState(), incoming, { force });
    if (nextState === this.tableState()) return;

    this.tableState.set(nextState);
    if (this.lockedVersion() !== null && incoming.version > (this.lockedVersion() ?? -1)) {
      this.lockedVersion.set(null);
    }

    this.announceStateChanges(previous, incoming);
  }

  private announceStateChanges(previous: TrucoTable | null, current: TrucoTable): void {
    if (current.phase === 'WAITING') {
      if (current.seats.length !== this.lastSeatCountAnnounced) {
        this.lastSeatCountAnnounced = current.seats.length;
        this.announcer.announce(
          this.i18n.t('casino.truco.waiting.seatsAnnounced', {
            current: current.seats.length,
            total: this.seatCount(),
          }),
        );
      }
      return;
    }

    const match = current.match;
    if (!match) return;

    if (match.finished && match.winnerTeam !== null) {
      const team = myTeamOf(current);
      const key = `finish:${current.tableId}:${match.winnerTeam}`;
      if (this.lastAnnouncedKey !== key) {
        this.lastAnnouncedKey = key;
        this.announcer.announce(
          this.i18n.t(
            team !== null && match.winnerTeam === team
              ? 'casino.truco.end.wonAnnounced'
              : 'casino.truco.end.lostAnnounced',
          ),
        );
      }
      return;
    }

    if (match.pendingCall) {
      const key = `call:${current.version}:${match.pendingCall.type}:${match.pendingCall.seatNo}`;
      if (this.lastAnnouncedKey !== key) {
        this.lastAnnouncedKey = key;
        this.announcer.announce(
          this.i18n.t('casino.truco.announcements.call', {
            player: this.seatShortName(match.pendingCall.seatNo),
            call: this.i18n.t(trucoCallBubbleKey(match.pendingCall.type)),
          }),
        );
      }
      return;
    }

    if (
      match.envidoResult &&
      (!previous?.match?.envidoResult || previous.match.handNo !== match.handNo)
    ) {
      const key = `envido:${match.handNo}:${match.envidoResult.seatNo}:${match.envidoResult.points}`;
      if (this.lastAnnouncedKey !== key) {
        this.lastAnnouncedKey = key;
        this.announcer.announce(this.envidoBannerText());
      }
      return;
    }

    if (previous?.match && previous.match.handNo !== match.handNo) {
      const key = `hand:${match.handNo}`;
      if (this.lastAnnouncedKey !== key) {
        this.lastAnnouncedKey = key;
        this.announcer.announce(
          this.i18n.t('casino.truco.announcements.newHand', { hand: match.handNo }),
        );
      }
      return;
    }

    if (match.currentSeat === current.mySeat) {
      const key = `turn:${current.version}`;
      if (this.lastAnnouncedKey !== key) {
        this.lastAnnouncedKey = key;
        this.announcer.announce(this.i18n.t('casino.truco.status.yourTurn'));
      }
    }
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private disposeScene(): void {
    if (this.sceneController) {
      this.sceneController.dispose();
      this.sceneController = null;
    }
  }
}
