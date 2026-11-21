import { describe, expect, it } from 'vitest';

import { BlackjackSettledRound, BlackjackTable } from '../../data-access/casino-play.models';
import {
  INITIAL_BLACKJACK_STATE,
  applyTableSnapshot,
  availableChipDenominations,
  buildDealerDisplay,
  buildSeatDisplays,
  canPlaceBet,
  detectNewSettledRound,
  findMySeat,
  formatBlackjackTotal,
  hasHandInPlay,
  isMyTurn,
  mapBlackjackShortcut,
  orderLegalActions,
  reduceBlackjackTable,
  validateBlackjackBet,
} from './blackjack-table.state';

function makeTable(overrides: Partial<BlackjackTable> = {}): BlackjackTable {
  return {
    tableId: 10,
    roomId: 3,
    phase: 'WAITING',
    phaseDeadline: null,
    version: 1,
    seats: [
      { seatNo: 1, studentId: 'stu-other', leaving: false },
      { seatNo: 2, studentId: 'stu-me', leaving: false },
    ],
    round: null,
    legalActions: [],
    lastRound: null,
    ...overrides,
  };
}

function makeSettled(roundId: number): BlackjackSettledRound {
  return {
    roundId,
    settledAt: '2026-11-20T01:10:00Z',
    dealerCards: ['KH', '7S'],
    dealerTotal: 17,
    seats: [
      {
        seatNo: 2,
        studentId: 'stu-me',
        abandoned: false,
        voided: false,
        insurance: 0,
        insuranceReturn: 0,
        totalStake: 10,
        totalReturn: 20,
        net: 10,
        hands: [{ cards: ['QS', '9D'], bet: 10, outcome: 'WIN', return: 20 }],
      },
    ],
  };
}

describe('blackjack-table.state', () => {
  describe('table reducer & version ordering', () => {
    it('accepts higher versions and ignores stale or duplicate versions of the same table', () => {
      const v1 = makeTable({ version: 1 });
      const v3 = makeTable({ version: 3, phase: 'BETTING' });
      const v2 = makeTable({ version: 2, phase: 'WAITING' });
      const v3Dup = makeTable({ version: 3, phase: 'PLAYING' });

      expect(applyTableSnapshot(null, v1)).toBe(v1);
      expect(applyTableSnapshot(v1, v3)).toBe(v3);
      expect(applyTableSnapshot(v3, v2)).toBe(v3);
      expect(applyTableSnapshot(v3, v3Dup)).toBe(v3);
    });

    it('accepts a snapshot from a different tableId even with a lower version', () => {
      const tableA = makeTable({ tableId: 10, version: 8 });
      const tableB = makeTable({ tableId: 11, version: 1 });

      expect(applyTableSnapshot(tableA, tableB)).toBe(tableB);
    });

    it('records historical lastRound on first snapshot without emitting newlySettled', () => {
      const initial = makeTable({ version: 5, lastRound: makeSettled(100) });
      const s1 = reduceBlackjackTable(INITIAL_BLACKJACK_STATE, initial);

      expect(s1.table).toBe(initial);
      expect(s1.seenRoundId).toBe(100);
      expect(s1.newlySettled).toBeNull();
    });

    it('detects a new settled round when a higher version brings a different roundId', () => {
      const s1 = reduceBlackjackTable(
        INITIAL_BLACKJACK_STATE,
        makeTable({ version: 5, lastRound: makeSettled(100) }),
      );
      const s2 = reduceBlackjackTable(
        s1,
        makeTable({ version: 6, phase: 'PLAYING', lastRound: null }),
      );
      expect(s2.newlySettled).toBeNull();
      expect(s2.seenRoundId).toBe(100);

      const settled101 = makeSettled(101);
      const s3 = reduceBlackjackTable(
        s2,
        makeTable({ version: 7, phase: 'WAITING', lastRound: settled101 }),
      );
      expect(s3.newlySettled).toEqual(settled101);
      expect(s3.seenRoundId).toBe(101);

      // Subsequent snapshot carrying the same settled round must not re-trigger settlement
      const s4 = reduceBlackjackTable(
        s3,
        makeTable({ version: 8, phase: 'BETTING', lastRound: settled101 }),
      );
      expect(s4.newlySettled).toBeNull();
      expect(detectNewSettledRound(101, s4.table)).toBeNull();
    });
  });

  describe('seat identification, turn & hand-in-play selectors', () => {
    it('identifies my seat by studentId and checks whether it is my turn', () => {
      const playingMyTurn = makeTable({
        phase: 'PLAYING',
        legalActions: ['STAND', 'HIT', 'DOUBLE'],
        round: {
          phase: 'PLAYING',
          currentSeat: 2,
          dealerCards: ['9C'],
          seats: [
            {
              seatNo: 2,
              studentId: 'stu-me',
              bet: 10,
              insurance: 0,
              abandoned: false,
              voided: false,
              hands: [
                { cards: ['AS', '6H'], bet: 10, fromSplit: false, doubled: false, done: false },
              ],
            },
          ],
        },
      });

      expect(findMySeat(playingMyTurn, 'stu-me')?.seatNo).toBe(2);
      expect(findMySeat(playingMyTurn, 'unknown')).toBeNull();
      expect(isMyTurn(playingMyTurn, 'stu-me')).toBe(true);
      expect(isMyTurn(playingMyTurn, 'stu-other')).toBe(false);
      expect(hasHandInPlay(playingMyTurn, 'stu-me')).toBe(true);
      expect(hasHandInPlay(playingMyTurn, 'stu-other')).toBe(false);
      expect(orderLegalActions(playingMyTurn.legalActions)).toEqual(['HIT', 'STAND', 'DOUBLE']);
    });

    it('marks canPlaceBet false once seated player has already placed a bet', () => {
      const waiting = makeTable({ phase: 'WAITING' });
      expect(canPlaceBet(waiting, 'stu-me', false, 50, 5)).toBe(true);
      expect(canPlaceBet(waiting, 'stu-me', true, 50, 5)).toBe(false);
      expect(canPlaceBet(waiting, 'stu-me', false, 4, 5)).toBe(false);

      const alreadyBet = makeTable({
        phase: 'BETTING',
        round: {
          phase: 'BETTING',
          currentSeat: null,
          dealerCards: [],
          seats: [
            {
              seatNo: 2,
              studentId: 'stu-me',
              bet: 10,
              insurance: 0,
              abandoned: false,
              voided: false,
              hands: [],
            },
          ],
        },
      });
      expect(canPlaceBet(alreadyBet, 'stu-me', false, 40, 5)).toBe(false);
      expect(canPlaceBet(alreadyBet, 'stu-other', false, 40, 5)).toBe(true);
    });
  });

  describe('totals, shortcuts, chip denominations and bet validation', () => {
    it('formats soft totals as hard/soft (e.g. 7/17) and natural/hard totals as a single number', () => {
      expect(formatBlackjackTotal(['AS', '6D'])).toBe('7/17');
      expect(formatBlackjackTotal(['AC', 'AH'])).toBe('2/12');
      expect(formatBlackjackTotal(['AS', 'KH'])).toBe('21');
      expect(formatBlackjackTotal(['9H', '8C'])).toBe('17');
      expect(formatBlackjackTotal(['KH', '7D', '8S'])).toBe('25');
    });

    it('maps H/S/D/P/I keyboard shortcuts only when present in legalActions', () => {
      expect(mapBlackjackShortcut('h', ['HIT', 'STAND'])).toBe('HIT');
      expect(mapBlackjackShortcut('S', ['HIT', 'STAND'])).toBe('STAND');
      expect(mapBlackjackShortcut('d', ['HIT', 'STAND'])).toBeNull();
      expect(mapBlackjackShortcut('d', ['HIT', 'STAND', 'DOUBLE'])).toBe('DOUBLE');
      expect(mapBlackjackShortcut('P', ['SPLIT', 'HIT'])).toBe('SPLIT');
      expect(mapBlackjackShortcut('i', ['INSURANCE', 'HIT'])).toBe('INSURANCE');
      expect(mapBlackjackShortcut('x', ['HIT', 'STAND'])).toBeNull();
    });

    it('computes usable chip denominations from room minBet/maxBet', () => {
      expect(availableChipDenominations(1, 10)).toEqual([1, 5]);
      expect(availableChipDenominations(5, 30)).toEqual([1, 5, 25]);
      expect(availableChipDenominations(10, 100)).toEqual([1, 5, 25, 100]);
    });

    it('validates bets against minBet, maxBet and available chips', () => {
      const cfg = { minBet: 5, maxBet: 30 };
      expect(validateBlackjackBet(0, cfg, 100)).toEqual({ ok: false, reason: 'invalidAmount' });
      expect(validateBlackjackBet(4, cfg, 100)).toEqual({ ok: false, reason: 'belowMinBet' });
      expect(validateBlackjackBet(35, cfg, 100)).toEqual({ ok: false, reason: 'aboveMaxBet' });
      expect(validateBlackjackBet(25, cfg, 20)).toEqual({
        ok: false,
        reason: 'insufficientChips',
      });
      expect(validateBlackjackBet(20, cfg, 20)).toEqual({ ok: true });
    });

    it('builds dealer & seat displays with hole card in PLAYING and settled outcomes in WAITING', () => {
      const playing = makeTable({
        phase: 'PLAYING',
        round: {
          phase: 'PLAYING',
          currentSeat: 2,
          dealerCards: ['AH'],
          seats: [
            {
              seatNo: 2,
              studentId: 'stu-me',
              bet: 10,
              insurance: 5,
              abandoned: false,
              voided: false,
              hands: [
                { cards: ['8S', '8D'], bet: 10, fromSplit: false, doubled: false, done: false },
              ],
            },
          ],
        },
      });
      const dealerPlaying = buildDealerDisplay(playing, null);
      expect(dealerPlaying.hasHoleCard).toBe(true);
      expect(dealerPlaying.totalLabel).toBe('1/11');

      const settled = makeSettled(105);
      const waiting = makeTable({ phase: 'WAITING', lastRound: settled });
      const dealerSettled = buildDealerDisplay(waiting, settled);
      expect(dealerSettled.hasHoleCard).toBe(false);
      expect(dealerSettled.totalLabel).toBe('17');

      const seats = buildSeatDisplays(waiting, 3, 'stu-me', settled);
      expect(seats).toHaveLength(3);
      expect(seats[1].isMe).toBe(true);
      expect(seats[1].net).toBe(10);
      expect(seats[1].hands[0].outcome).toBe('WIN');
    });
  });
});
