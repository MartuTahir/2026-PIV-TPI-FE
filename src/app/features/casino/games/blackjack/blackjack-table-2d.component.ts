import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericIcon, GenericTitle } from '@2026-p4-fe/ui';
import type { GenericIconName } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { BlackjackHandOutcome, CasinoTablePhase } from '../../data-access/casino-play.models';
import { unitAmount } from '../../data-access/casino-room-display';
import {
  BlackjackDealerDisplay,
  BlackjackSeatDisplay,
  CardBadgeModel,
  cardBadgeModel,
} from './blackjack-table.state';

type BadgeTone = 'gold' | 'success' | 'danger' | 'neutral';

interface OutcomePresentation {
  readonly tone: BadgeTone;
  readonly appearance: 'soft' | 'outline';
  readonly icon: GenericIconName | null;
  readonly labelKey: string;
}

const OUTCOME_MAP: Readonly<Record<BlackjackHandOutcome, OutcomePresentation>> = {
  BLACKJACK: {
    tone: 'gold',
    appearance: 'soft',
    icon: 'star',
    labelKey: 'casino.blackjack.outcome.blackjack',
  },
  WIN: {
    tone: 'success',
    appearance: 'soft',
    icon: 'check',
    labelKey: 'casino.blackjack.outcome.win',
  },
  PUSH: {
    tone: 'neutral',
    appearance: 'outline',
    icon: null,
    labelKey: 'casino.blackjack.outcome.push',
  },
  LOSE: {
    tone: 'danger',
    appearance: 'soft',
    icon: 'close',
    labelKey: 'casino.blackjack.outcome.lose',
  },
  BUST: {
    tone: 'danger',
    appearance: 'soft',
    icon: 'alert',
    labelKey: 'casino.blackjack.outcome.bust',
  },
};

/**
 * Accessible DOM representation of the blackjack table:
 * - In `'full'` mode (WebGL unavailable fallback), renders a styled felt table with European
 *   rules banner, dealer hand, and every seat's cards, totals, bets, and outcomes.
 * - In `'compact'` mode (paired beneath the decorative 3D canvas), keeps every card, total,
 *   seat identity, bet, and outcome readable in DOM for screen readers and quick scanning.
 */
@Component({
  selector: 'app-blackjack-table-2d',
  imports: [GenericBadge, GenericCallout, GenericIcon, GenericTitle, TPipe],
  templateUrl: './blackjack-table-2d.component.html',
  styleUrl: './blackjack-table-2d.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlackjackTable2dComponent {
  private readonly i18n = inject(I18nPort);

  readonly mode = input<'full' | 'compact'>('full');
  readonly phase = input<CasinoTablePhase>('WAITING');
  readonly dealer = input.required<BlackjackDealerDisplay>();
  readonly seats = input.required<readonly BlackjackSeatDisplay[]>();
  readonly payoutLine = input('');
  readonly dealerRuleLine = input('');
  readonly insuranceLine = input('');
  readonly showFallbackNotice = input(false);

  protected readonly dealerCards = computed<readonly CardBadgeModel[]>(() =>
    this.dealer().cards.map(cardBadgeModel),
  );

  protected readonly visibleSeats = computed<readonly BlackjackSeatDisplay[]>(() => {
    const all = this.seats();
    if (this.mode() === 'full') return all;
    const active = all.filter(seat => seat.occupied || seat.hands.length > 0);
    return active.length > 0 ? active : all;
  });

  protected cardsOf(codes: readonly string[]): readonly CardBadgeModel[] {
    return codes.map(cardBadgeModel);
  }

  protected seatTitle(seat: BlackjackSeatDisplay): string {
    this.i18n.lang();
    if (seat.isMe) return this.i18n.t('casino.blackjack.seat.you');
    if (seat.occupied || seat.hands.length > 0) {
      return this.i18n.t('casino.blackjack.seat.player', { number: seat.seatNo });
    }
    return this.i18n.t('casino.blackjack.seat.empty', { number: seat.seatNo });
  }

  protected cardAriaLabel(card: CardBadgeModel): string {
    this.i18n.lang();
    return this.i18n.t('casino.blackjack.cardLabel', {
      rank: card.rank,
      suit: this.i18n.t(`casino.blackjack.suits.${card.suitKey}`),
    });
  }

  protected chipsText(amount: number): string {
    this.i18n.lang();
    return unitAmount(this.i18n, 'chip', amount);
  }

  protected outcomeOf(outcome: BlackjackHandOutcome): OutcomePresentation {
    return OUTCOME_MAP[outcome];
  }
}
