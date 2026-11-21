import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCoinDelta,
  GenericDataList,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericLiveAnnouncer,
  GenericSkeleton,
  GenericSlider,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { extractMarketSlug } from '../../../marketplace/data-access/market-api-error';
import { recordCourseAccess } from '../../../courses/data-access/course-access.util';
import { casinoErrorText } from '../../data-access/casino-errors';
import {
  CasinoSession,
  isOpenSessionStatus,
  isPendingSessionStatus,
} from '../../data-access/casino-play.models';
import {
  coinAmount,
  enumKey,
  plainNumber,
  unitAmount,
} from '../../data-access/casino-room-display';
import { CasinoSessionService } from '../../data-access/casino-session.service';
import { CasinoService } from '../../data-access/casino.service';
import { BlackjackGameComponent } from '../../games/blackjack/blackjack-game.component';
import { RouletteGameComponent } from '../../games/roulette/roulette-game.component';
import { TrucoGameComponent } from '../../games/truco/truco-game.component';
import { clearCardTextureCache, clearChipTextureCache } from '../../ui/casino-3d';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoPlayHudComponent } from '../../ui/casino-play-hud/casino-play-hud.component';

type PlayViewState = 'lobby' | 'pendingHold' | 'rejected' | 'active' | 'summary';

/** Why the exact buy-in field was adjusted: room minimum, room maximum or wallet balance. */
type BuyInClamp = 'min' | 'max' | 'balance';

/**
 * Student casino play container (`/game-rooms/:courseId/rooms/:roomId/play`).
 *
 * Loads the published room and the student's sessions, resumes any open session in this room, or
 * presents the buy-in lobby. Once active, renders the HUD and delegates table play to the game
 * component (`app-roulette-game`, `app-blackjack-game`, `app-truco-game`).
 */
@Component({
  selector: 'app-casino-play-page',
  imports: [
    BlackjackGameComponent,
    CasinoLoadErrorComponent,
    CasinoPlayHudComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCoinDelta,
    GenericDataList,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericSkeleton,
    GenericSlider,
    GenericSpinner,
    GenericTitle,
    PageComponent,
    RouletteGameComponent,
    RouterLink,
    TPipe,
    TrucoGameComponent,
  ],
  templateUrl: './casino-play-page.component.html',
  styleUrl: './casino-play-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Game mode takes the shell's whole content area (fixed height, no page scroll).
  host: { '[attr.data-shell-fullbleed]': "gameMode() ? '' : null" },
})
export class CasinoPlayPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly casino = inject(CasinoService);
  private readonly sessions = inject(CasinoSessionService);
  private readonly announcer = inject(GenericLiveAnnouncer);
  private readonly destroyRef = inject(DestroyRef);

  /** Route params. */
  readonly courseId = input.required<string>();
  readonly roomId = input.required<string>();

  private readonly roomResource = this.casino.room(
    () => this.courseId(),
    () => this.roomId(),
    () => false,
  );
  private readonly sessionsResource = this.sessions.mine(() => this.courseId());
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);
  private readonly accountingService = inject(AccountingService);
  private readonly accounting = this.accountingService.userAccounting;

  protected readonly room = computed(() => valueOr(this.roomResource, undefined));
  protected readonly roomError = computed(() => this.roomResource.error());
  protected readonly sessionsError = computed(() => this.sessionsResource.error());
  protected readonly sessionsLoading = computed(() => this.sessionsResource.isLoading());

  protected readonly courseName = computed(() => {
    const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
    return cohort ? cohortDisplayName(cohort) : '';
  });

  protected readonly roomsLink = computed(
    () => `/game-rooms/${encodeURIComponent(this.courseId())}`,
  );
  protected readonly detailLink = computed(
    () => `${this.roomsLink()}/rooms/${encodeURIComponent(this.roomId())}`,
  );

  /** Current session managed by this screen (resumed or newly opened). */
  protected readonly currentSession = signal<CasinoSession | null>(null);
  protected readonly lastDelta = signal<number | null>(null);
  protected readonly opening = signal(false);
  protected readonly cashingOut = signal(false);
  protected readonly actionError = signal('');
  protected readonly pollError = signal('');
  /** A HUD dialog (rules or cash-out) covers the table: the roulette holds its window and result. */
  protected readonly tableInterrupted = signal(false);

  /** Prevents re-adopting a session after the student starts a fresh buy-in flow. */
  private readonly resumedForRoom = signal<string | null>(null);
  private pollSub: Subscription | null = null;

  private readonly sessionStatus = computed(() => this.currentSession()?.status);

  protected readonly isTruco = computed(() => this.room()?.game === 'TRUCO');
  protected readonly gameKey = computed(() => enumKey(this.room()?.game ?? 'ROULETTE'));

  protected readonly minBuyIn = computed(() => {
    const room = this.room();
    if (!room) return 1;
    return room.game === 'TRUCO' ? room.config.stake : room.config.minBuyIn;
  });

  /** Room ceiling for the buy-in, before looking at the wallet. */
  private readonly roomMaxBuyIn = computed(() => {
    const room = this.room();
    if (!room) return 100;
    return room.game === 'TRUCO' ? room.config.stake : room.config.maxBuyIn;
  });

  /** Coins of this course's wallet (same source as the topbar pill), or null while unknown. */
  protected readonly walletCoins = computed<number | null>(() => {
    if (!this.accounting.hasValue()) return null;
    const course = this.accounting.value().courses.find(item => item.courseId === this.courseId());
    // A balance that is not a number is unknown: never cap the buy-in with NaN.
    return course && Number.isFinite(course.coins) ? course.coins : null;
  });

  /** The wallet cannot cover the room's minimum entry. */
  protected readonly insufficientBalance = computed(() => {
    const coins = this.walletCoins();
    return coins !== null && coins < this.minBuyIn();
  });

  /** Effective ceiling: the room maximum capped at the wallet balance (never below the minimum). */
  protected readonly maxBuyIn = computed(() => {
    const coins = this.walletCoins();
    const roomMax = this.roomMaxBuyIn();
    if (coins === null || coins >= roomMax) return roomMax;
    return Math.max(this.minBuyIn(), coins);
  });

  /** Set when the exact field was adjusted on blur; cleared when the student types again. */
  protected readonly buyInClamp = signal<BuyInClamp | null>(null);

  protected readonly walletText = computed(() => {
    this.i18n.lang();
    const coins = this.walletCoins();
    if (coins === null) return '';
    return this.i18n.t('casino.play.lobby.walletBalance', {
      coins: unitAmount(this.i18n, 'coin', coins),
    });
  });

  protected readonly insufficientText = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.play.lobby.insufficientBalance', {
      min: unitAmount(this.i18n, 'coin', this.minBuyIn()),
    });
  });

  protected readonly buyInHint = computed(() => {
    this.i18n.lang();
    const clamp = this.buyInClamp();
    if (clamp) {
      return this.i18n.t(`casino.play.lobby.clamped.${clamp}`, {
        amount: plainNumber(this.i18n, this.buyIn()),
      });
    }
    return this.i18n.t('casino.play.lobby.buyInRangeHint', { range: this.buyInRangeLabel() });
  });

  /** Selected buy-in amount; resets cleanly when switching rooms. */
  protected readonly buyIn = linkedSignal(() => this.minBuyIn());
  /** Text shown in the exact buy-in field; snaps back to the clamped amount on blur. */
  protected readonly buyInInput = linkedSignal(() => String(this.buyIn()));
  /** Last number typed in the exact field (buyInInput re-links to the clamped amount meanwhile). */
  private typedBuyIn: number | null = null;

  protected readonly buyInRangeValid = computed(() => {
    const value = this.buyIn();
    return (
      !this.insufficientBalance() &&
      Number.isInteger(value) &&
      value >= this.minBuyIn() &&
      value <= this.maxBuyIn()
    );
  });

  protected readonly roomClosed = computed(() => {
    const room = this.room();
    if (!room) return false;
    return room.openNow === false || room.status === 'PAUSED';
  });

  protected readonly scheduleText = computed(() => {
    this.i18n.lang();
    const room = this.room();
    if (!room?.opensAt || !room.closesAt) return '';
    return this.i18n.t('casino.value.schedule', {
      from: room.opensAt.slice(0, 5),
      to: room.closesAt.slice(0, 5),
    });
  });

  protected readonly viewState = computed<PlayViewState>(() => {
    const session = this.currentSession();
    if (!session) return 'lobby';
    switch (session.status) {
      case 'PENDING_HOLD':
      case 'PENDING_DEBIT':
        return 'pendingHold';
      case 'REJECTED':
        return 'rejected';
      case 'ACTIVE':
        return 'active';
      case 'PAYOUT_PENDING':
      case 'PAYOUT_FAILED':
      case 'CLOSED':
        return 'summary';
    }
  });

  /** The table is live: the page switches to the full-height game layout. */
  protected readonly gameMode = computed(() => this.viewState() === 'active');

  protected readonly summaryCashedOut = computed(() => {
    const session = this.currentSession();
    if (!session) return 0;
    return session.payoutAmount ?? session.chips;
  });

  protected readonly summaryNet = computed(() => {
    const session = this.currentSession();
    if (!session) return 0;
    return this.summaryCashedOut() - session.buyIn;
  });

  protected readonly summaryFacts = computed(() => {
    this.i18n.lang();
    const session = this.currentSession();
    if (!session) return [];
    const facts = [
      {
        label: this.i18n.t('casino.play.summary.buyIn'),
        value: coinAmount(this.i18n, session.buyIn),
      },
      {
        label: this.i18n.t('casino.play.summary.cashedOut'),
        value: coinAmount(this.i18n, this.summaryCashedOut()),
      },
    ];
    if (session.closeReason) {
      facts.push({
        label: this.i18n.t('casino.play.summary.reasonLabel'),
        value: this.i18n.t(`casino.play.closeReason.${enumKey(session.closeReason)}`),
      });
    }
    return facts;
  });

  protected readonly payoutStatusTone = computed<'gold' | 'success' | 'danger' | 'neutral'>(() => {
    const status = this.currentSession()?.status;
    if (status === 'PAYOUT_PENDING') return 'gold';
    if (status === 'PAYOUT_FAILED') return 'danger';
    return this.summaryCashedOut() > 0 ? 'success' : 'neutral';
  });

  protected readonly payoutStatusKey = computed(() => {
    const status = this.currentSession()?.status;
    if (status === 'PAYOUT_PENDING') return 'casino.play.summary.statusPending';
    if (status === 'PAYOUT_FAILED') return 'casino.play.summary.statusFailed';
    return this.summaryCashedOut() > 0
      ? 'casino.play.summary.statusCredited'
      : 'casino.play.summary.statusNoPayout';
  });

  /** The lobby buys with coins: one unit until the student sits at the table (A8). */
  protected readonly buyInCoinsLabel = computed(() => {
    this.i18n.lang();
    return unitAmount(this.i18n, 'coin', this.buyIn());
  });

  protected readonly buyInRangeLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.detail.range', {
      min: plainNumber(this.i18n, this.minBuyIn()),
      max: plainNumber(this.i18n, this.maxBuyIn()),
    });
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopPolling();
      clearCardTextureCache();
      clearChipTextureCache();
    });

    // Playing counts as opening the course: Billetera and the sidebar shortcuts open it next time.
    effect(() => recordCourseAccess(this.courseId()));

    // The wallet moves when a buy-in settles (debit) and when the chips are cashed out (credit):
    // read it again so the topbar, `maxBuyIn` and `insufficientBalance` use the fresh balance.
    effect(() => {
      const status = this.sessionStatus();
      if (status === 'ACTIVE' || status === 'CLOSED')
        untracked(() => this.accountingService.refresh());
    });

    // Resumes the latest open session of this room once room + sessions have loaded.
    effect(() => {
      const room = this.room();
      const page = valueOr(this.sessionsResource, undefined);
      if (!room || !page) return;
      const roomKey = `${this.courseId()}:${room.roomId}`;
      if (untracked(() => this.resumedForRoom()) === roomKey) return;
      untracked(() => {
        this.resumedForRoom.set(roomKey);
        if (this.currentSession()) return;
        const open = page.content.find(
          item => item.roomId === room.roomId && isOpenSessionStatus(item.status),
        );
        if (!open) return;
        this.currentSession.set(open);
        this.lastDelta.set(null);
        if (isPendingSessionStatus(open.status)) {
          this.startPolling(open);
        }
      });
    });
  }

  protected reload(): void {
    this.roomResource.reload();
    this.sessionsResource.reload();
  }

  protected onBuyInInputChange(raw: string): void {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    this.typedBuyIn = parsed;
    this.buyInClamp.set(null);
    const clamped = Math.min(this.maxBuyIn(), Math.max(this.minBuyIn(), parsed));
    this.buyIn.set(clamped);
  }

  /** On blur: show the amount actually used and say why it changed (A7). */
  protected syncBuyInInput(): void {
    const typed = this.typedBuyIn;
    const amount = this.buyIn();
    this.typedBuyIn = null;
    this.buyInInput.set(String(amount));
    if (typed === null || typed === amount) return;
    const clamp: BuyInClamp =
      typed < amount ? 'min' : amount < this.roomMaxBuyIn() ? 'balance' : 'max';
    this.buyInClamp.set(clamp);
    this.announcer.announce(this.buyInHint());
  }

  protected buyChips(): void {
    const room = this.room();
    if (!room || this.opening() || this.roomClosed() || !this.buyInRangeValid()) return;
    this.buyInClamp.set(null);

    this.opening.set(true);
    this.actionError.set('');
    this.pollError.set('');

    this.sessions.open(this.courseId(), room.roomId, this.buyIn()).subscribe({
      next: session => {
        this.opening.set(false);
        this.lastDelta.set(null);
        this.currentSession.set(session);
        if (isPendingSessionStatus(session.status)) {
          this.announcer.announce(this.i18n.t('casino.play.waiting.announced'));
          this.startPolling(session);
        } else if (session.status === 'ACTIVE') {
          this.announcer.announce(
            this.i18n.t('casino.play.active.readyAnnounced', {
              chips: unitAmount(this.i18n, 'chip', session.chips),
            }),
          );
        }
      },
      error: (failure: unknown) => {
        this.opening.set(false);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  protected retrySettlement(): void {
    const session = this.currentSession();
    if (!session) return;
    this.startPolling(session);
  }

  protected backToLobby(): void {
    this.stopPolling();
    this.currentSession.set(null);
    this.lastDelta.set(null);
    this.actionError.set('');
    this.pollError.set('');
    this.accountingService.refresh();
  }

  protected onChipsChange(nextChips: number): void {
    const current = this.currentSession();
    if (!current) return;
    const delta = nextChips - current.chips;
    if (delta !== 0) this.lastDelta.set(delta);
    this.currentSession.set({ ...current, chips: nextChips });
  }

  protected onSessionChange(nextSession: CasinoSession): void {
    const previous = this.currentSession();
    if (previous) {
      const delta = nextSession.chips - previous.chips;
      if (delta !== 0) this.lastDelta.set(delta);
    }
    this.currentSession.set(nextSession);
    if (isPendingSessionStatus(nextSession.status)) {
      this.startPolling(nextSession);
    } else {
      this.stopPolling();
      if (nextSession.status === 'CLOSED') {
        this.announcer.announce(this.i18n.t('casino.play.summary.closedAnnounced'));
      }
    }
  }

  protected cashOut(): void {
    const session = this.currentSession();
    if (!session || this.cashingOut()) return;

    this.cashingOut.set(true);
    this.actionError.set('');

    this.sessions.cashOut(this.courseId(), session.sessionId).subscribe({
      next: updated => {
        this.cashingOut.set(false);
        this.currentSession.set(updated);
        if (isPendingSessionStatus(updated.status)) {
          this.announcer.announce(this.i18n.t('casino.play.summary.pendingAnnounced'));
          this.startPolling(updated);
        } else {
          this.announcer.announce(this.i18n.t('casino.play.summary.closedAnnounced'));
        }
      },
      error: (failure: unknown) => {
        this.cashingOut.set(false);
        this.actionError.set(casinoErrorText(this.i18n, failure));
        // The backend already closed it: re-read the session so the view leaves `active`.
        if (extractMarketSlug(failure) === 'casino-session-not-active') this.startPolling(session);
      },
    });
  }

  private startPolling(session: CasinoSession): void {
    this.stopPolling();
    this.pollError.set('');
    this.pollSub = this.sessions.waitUntilSettled(this.courseId(), session.sessionId).subscribe({
      next: latest => {
        this.currentSession.set(latest);
        if (latest.status === 'ACTIVE') {
          this.announcer.announce(
            this.i18n.t('casino.play.active.readyAnnounced', {
              chips: unitAmount(this.i18n, 'chip', latest.chips),
            }),
          );
        } else if (latest.status === 'REJECTED') {
          this.announcer.announce(this.i18n.t('casino.play.rejected.announced'));
        } else if (latest.status === 'CLOSED') {
          this.announcer.announce(this.i18n.t('casino.play.summary.closedAnnounced'));
        }
      },
      error: () => {
        this.pollError.set(this.i18n.t('casino.play.waiting.timeoutError'));
      },
    });
  }

  private stopPolling(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = null;
    }
  }
}
