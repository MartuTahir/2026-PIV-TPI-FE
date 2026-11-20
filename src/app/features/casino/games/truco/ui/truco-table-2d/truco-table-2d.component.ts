import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButtonStyle, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  TrucoPendingCall,
  TrucoSeat,
  TrucoTableCard,
} from '../../../../data-access/casino-play.models';
import {
  RelativeSeatInfo,
  TrucoTrickGroup,
  cardsRemainingForSeat,
  groupTricks,
  relativeSeatPositions,
  spanishCardParts,
  trucoCallBubbleKey,
} from '../../truco-logic';

/**
 * 2D DOM fallback table for Truco when WebGL is unavailable or its context is lost.
 *
 * Exposes the exact same gameplay state and controls as the 3D scene: seats arranged around a
 * round baize table with the viewer at the bottom, mano marker, active turn highlight, speech
 * bubble for pending calls, opponent face-down cards, trick rows with raised winning cards, and
 * clickable/keyboard-operable Spanish cards in the viewer's hand.
 */
@Component({
  selector: 'app-truco-table-2d',
  imports: [GenericBadge, GenericButtonStyle, GenericCallout, TPipe],
  templateUrl: './truco-table-2d.component.html',
  styleUrl: './truco-table-2d.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrucoTable2dComponent {
  private readonly i18n = inject(I18nPort);

  readonly seatCount = input.required<2 | 4 | 6>();
  readonly seats = input.required<readonly TrucoSeat[]>();
  readonly mySeat = input<number | null>(null);
  readonly manoSeat = input<number | null>(null);
  readonly currentSeat = input<number | null>(null);
  readonly pendingCall = input<TrucoPendingCall | null>(null);
  readonly tableCards = input<readonly TrucoTableCard[]>([]);
  readonly myCards = input<readonly string[]>([]);
  readonly canPlayCard = input(false);
  readonly busy = input(false);
  readonly isWaiting = input(false);
  readonly showFallbackNotice = input(true);

  readonly cardPlayed = output<string>();

  protected readonly relativeSeats = computed<readonly RelativeSeatInfo[]>(() =>
    relativeSeatPositions(this.seatCount(), this.mySeat(), this.seats()),
  );

  protected readonly otherSeats = computed(() => this.relativeSeats().filter(seat => !seat.isMe));

  protected readonly mySeatInfo = computed(
    () => this.relativeSeats().find(seat => seat.isMe) ?? null,
  );

  protected readonly tricks = computed<readonly TrucoTrickGroup[]>(() =>
    groupTricks(this.tableCards(), this.seatCount()),
  );

  protected readonly myCardViews = computed(() => {
    this.i18n.lang();
    return this.myCards().map((code, index) => {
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

  protected remainingCardIndices(seatNo: number): readonly number[] {
    if (this.isWaiting()) return [];
    const count = cardsRemainingForSeat(seatNo, this.tableCards());
    return Array.from({ length: count }, (_, idx) => idx);
  }

  protected seatDisplayName(seat: RelativeSeatInfo): string {
    this.i18n.lang();
    if (!seat.occupied) return this.i18n.t('casino.truco.seats.empty');
    if (seat.isMe) return this.i18n.t('casino.truco.seats.you');
    return this.i18n.t('casino.truco.seats.player', { seat: seat.seatNo });
  }

  protected callText(call: TrucoPendingCall): string {
    this.i18n.lang();
    return this.i18n.t(trucoCallBubbleKey(call.type));
  }

  protected cardDisplay(code: string): { number: string; suit: string; label: string } {
    this.i18n.lang();
    const parts = spanishCardParts(code);
    if (!parts) return { number: code, suit: '', label: code };
    const suitName = this.i18n.t(parts.suitKey);
    return {
      number: String(parts.number),
      suit: parts.suit,
      label: this.i18n.t('casino.truco.cardLabel', { number: parts.number, suit: suitName }),
    };
  }

  protected seatShortName(seatNo: number): string {
    this.i18n.lang();
    if (seatNo === this.mySeat()) return this.i18n.t('casino.truco.seats.you');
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

  protected play(code: string): void {
    if (!this.canPlayCard() || this.busy()) return;
    this.cardPlayed.emit(code);
  }
}
